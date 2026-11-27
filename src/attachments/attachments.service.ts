import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { unlink } from 'fs/promises';
import { join } from 'path';
import { Repository } from 'typeorm';
import { Attachment } from './attachment.entity';

@Injectable()
export class AttachmentsService {
  constructor(
    @InjectRepository(Attachment)
    private readonly attachments: Repository<Attachment>,
  ) {}

  async findOne(id: number) {
    const file = await this.attachments.findOne({
      where: { id },
      relations: { report: true },
    });
    if (!file) {
      throw new NotFoundException('Attachment not found');
    }
    return {
      id: file.id,
      originalName: file.originalName,
      mimeType: file.mimeType,
      size: file.size,
      url: `/uploads/${file.storedName}`,
      reportId: file.report.id,
      createdAt: file.createdAt,
    };
  }

  async remove(id: number): Promise<void> {
    const file = await this.attachments.findOne({ where: { id } });
    if (!file) {
      throw new NotFoundException('Attachment not found');
    }
    await this.attachments.remove(file);
    await unlink(join(process.cwd(), 'uploads', file.storedName)).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') {
          throw new BadRequestException('Attachment file could not be removed');
        }
      },
    );
  }
}
