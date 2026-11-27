import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { unlink } from 'fs/promises';
import { join } from 'path';
import { Repository } from 'typeorm';
import { Attachment } from '../attachments/attachment.entity';
import { PHOTO_MIME_TYPES } from '../common/photo-upload';
import { ReportStatus } from '../common/enums/report-status.enum';
import { Category } from '../categories/category.entity';
import { User } from '../users/user.entity';
import { CreateReportDto } from './dto/create-report.dto';
import { ListReportsQueryDto } from './dto/list-reports-query.dto';
import { UpdateReportDto } from './dto/update-report.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { Report } from './report.entity';
import { ReportStatusHistory } from './report-status-history.entity';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Report)
    private readonly reports: Repository<Report>,
    @InjectRepository(ReportStatusHistory)
    private readonly history: Repository<ReportStatusHistory>,
    @InjectRepository(Attachment)
    private readonly attachments: Repository<Attachment>,
    @InjectRepository(Category)
    private readonly categories: Repository<Category>,
  ) {}

  async create(dto: CreateReportDto, file?: Express.Multer.File) {
    if (file) {
      this.assertImage(file);
    }
    const category = await this.categories.findOne({
      where: { id: dto.categoryId, isActive: true },
    });
    if (!category) {
      if (file) {
        await this.removeFile(file.filename);
      }
      throw new BadRequestException(
        'Choose an active issue category before submitting',
      );
    }

    const report = await this.saveWithUniqueCode(dto, category);
    await this.history.save(
      this.history.create({
        report,
        status: ReportStatus.SUBMITTED,
        note: 'Report submitted',
        changedBy: null,
      }),
    );
    if (file) {
      await this.storeAttachment(report, file);
    }
    return this.findPublicByCode(report.reportCode);
  }

  async findPublicByCode(reportCode: string) {
    const report = await this.findByCode(reportCode);
    return this.toPublic(report);
  }

  async findAll(query: ListReportsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const qb = this.reports
      .createQueryBuilder('report')
      .leftJoinAndSelect('report.category', 'category')
      .orderBy('report.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.status) {
      qb.andWhere('report.status = :status', { status: query.status });
    }
    if (query.categoryId) {
      qb.andWhere('category.id = :categoryId', {
        categoryId: query.categoryId,
      });
    }
    if (query.q) {
      qb.andWhere(
        '(report.description LIKE :q OR report.location LIKE :q OR report.reportCode LIKE :q)',
        { q: `%${query.q.trim()}%` },
      );
    }

    const [rows, total] = await qb.getManyAndCount();
    return {
      data: rows.map((report) => this.toListItem(report)),
      meta: { page, limit, total },
    };
  }

  async summary() {
    const statusRows = await this.reports
      .createQueryBuilder('report')
      .select('report.status', 'status')
      .addSelect('COUNT(report.id)', 'total')
      .groupBy('report.status')
      .getRawMany<{ status: ReportStatus; total: string }>();

    const categoryRows = await this.reports
      .createQueryBuilder('report')
      .leftJoin('report.category', 'category')
      .select('category.id', 'categoryId')
      .addSelect('category.name', 'categoryName')
      .addSelect('COUNT(report.id)', 'total')
      .groupBy('category.id')
      .addGroupBy('category.name')
      .orderBy('category.name', 'ASC')
      .getRawMany<{
        categoryId: number;
        categoryName: string;
        total: string;
      }>();

    const byStatus = Object.values(ReportStatus).reduce(
      (totals, status) => {
        totals[status] = 0;
        return totals;
      },
      {} as Record<ReportStatus, number>,
    );
    for (const row of statusRows) {
      byStatus[row.status] = Number(row.total);
    }

    const total = Object.values(byStatus).reduce((sum, count) => sum + count, 0);
    return {
      total,
      byStatus,
      byCategory: categoryRows.map((row) => ({
        categoryId: Number(row.categoryId),
        categoryName: row.categoryName,
        total: Number(row.total),
      })),
    };
  }

  async findOne(id: number) {
    return this.toStaff(await this.load(id));
  }

  async findStaffByCode(reportCode: string) {
    return this.toStaff(await this.findByCode(reportCode));
  }

  async update(id: number, dto: UpdateReportDto) {
    const report = await this.load(id);
    if (dto.categoryId) {
      const category = await this.categories.findOne({
        where: { id: dto.categoryId },
      });
      if (!category) {
        throw new BadRequestException('Category not found');
      }
      report.category = category;
    }
    if (dto.description !== undefined) {
      report.description = dto.description;
    }
    if (dto.location !== undefined) {
      report.location = dto.location;
    }
    if (dto.staffNotes !== undefined) {
      report.staffNotes = dto.staffNotes;
    }
    await this.reports.save(report);
    return this.toStaff(await this.load(id));
  }

  async changeStatus(id: number, dto: UpdateStatusDto, staff: User) {
    const report = await this.load(id);
    report.status = dto.status;
    if (dto.status === ReportStatus.VERIFIED) {
      report.verifiedBy = staff;
    }
    await this.reports.save(report);
    await this.history.save(
      this.history.create({
        report,
        status: dto.status,
        note: dto.note?.length ? dto.note : `Status set to ${dto.status}`,
        changedBy: staff,
      }),
    );
    return this.toStaff(await this.load(id));
  }

  async remove(id: number) {
    const report = await this.load(id);
    const files = report.attachments ?? [];
    await this.reports.delete(id);
    await Promise.all(files.map((file) => this.removeFile(file.storedName)));
  }

  async addAttachment(id: number, file?: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Photo file is required');
    }
    this.assertImage(file);
    const report = await this.load(id);
    const saved = await this.storeAttachment(report, file);
    return this.toAttachment(saved);
  }

  async listAttachments(id: number) {
    await this.load(id);
    const files = await this.attachments.find({
      where: { report: { id } },
      order: { id: 'ASC' },
    });
    return files.map((file) => this.toAttachment(file));
  }

  private async saveWithUniqueCode(dto: CreateReportDto, category: Category) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        return await this.reports.save(
          this.reports.create({
            reportCode: this.generateReportCode(),
            description: dto.description,
            location: dto.location,
            status: ReportStatus.SUBMITTED,
            staffNotes: null,
            category,
            verifiedBy: null,
          }),
        );
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code !== 'ER_DUP_ENTRY') {
          throw error;
        }
      }
    }
    throw new BadRequestException('Could not generate a unique report ID');
  }

  private generateReportCode(): string {
    let code = 'BR-';
    for (let index = 0; index < 6; index += 1) {
      const pick = Math.floor(Math.random() * CODE_ALPHABET.length);
      code += CODE_ALPHABET[pick];
    }
    return code;
  }

  private async storeAttachment(report: Report, file: Express.Multer.File) {
    return this.attachments.save(
      this.attachments.create({
        report,
        originalName: file.originalname,
        storedName: file.filename,
        mimeType: file.mimetype,
        size: file.size,
      }),
    );
  }

  private assertImage(file: Express.Multer.File) {
    if (!PHOTO_MIME_TYPES.includes(file.mimetype)) {
      void this.removeFile(file.filename);
      throw new BadRequestException(
        'Photo must be a JPEG, PNG, or WEBP image',
      );
    }
  }

  private async findByCode(reportCode: string) {
    const report = await this.reports.findOne({
      where: { reportCode: reportCode.toUpperCase() },
      relations: {
        category: true,
        attachments: true,
        history: { changedBy: true },
        verifiedBy: true,
      },
    });
    if (!report) {
      throw new NotFoundException('Report not found');
    }
    return report;
  }

  private async load(id: number) {
    const report = await this.reports.findOne({
      where: { id },
      relations: {
        category: true,
        attachments: true,
        history: { changedBy: true },
        verifiedBy: true,
      },
    });
    if (!report) {
      throw new NotFoundException('Report not found');
    }
    return report;
  }

  private toPublic(report: Report) {
    const history = [...(report.history ?? [])].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
    return {
      reportCode: report.reportCode,
      description: report.description,
      location: report.location,
      status: report.status,
      category: {
        id: report.category.id,
        name: report.category.name,
      },
      attachments: (report.attachments ?? []).map((file) =>
        this.toAttachment(file),
      ),
      history: history.map((entry) => ({
        status: entry.status,
        note: entry.note,
        createdAt: entry.createdAt,
      })),
      submittedAt: report.createdAt,
      updatedAt: report.updatedAt,
    };
  }

  private toStaff(report: Report) {
    const history = [...(report.history ?? [])].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
    return {
      id: report.id,
      ...this.toPublic(report),
      staffNotes: report.staffNotes,
      verifiedBy: report.verifiedBy
        ? {
            id: report.verifiedBy.id,
            fullName: report.verifiedBy.fullName,
          }
        : null,
      history: history.map((entry) => ({
        id: entry.id,
        status: entry.status,
        note: entry.note,
        createdAt: entry.createdAt,
        changedBy: entry.changedBy
          ? { id: entry.changedBy.id, fullName: entry.changedBy.fullName }
          : null,
      })),
    };
  }

  private toListItem(report: Report) {
    return {
      id: report.id,
      reportCode: report.reportCode,
      description: report.description,
      location: report.location,
      status: report.status,
      category: {
        id: report.category.id,
        name: report.category.name,
      },
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
    };
  }

  private toAttachment(file: Attachment) {
    return {
      id: file.id,
      originalName: file.originalName,
      mimeType: file.mimeType,
      size: file.size,
      url: `/uploads/${file.storedName}`,
      createdAt: file.createdAt,
    };
  }

  private async removeFile(storedName: string) {
    await unlink(join(process.cwd(), 'uploads', storedName)).catch(() => undefined);
  }
}
