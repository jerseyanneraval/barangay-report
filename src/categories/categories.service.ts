import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Report } from '../reports/report.entity';
import { Category } from './category.entity';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly categories: Repository<Category>,
    @InjectRepository(Report)
    private readonly reports: Repository<Report>,
  ) {}

  async create(dto: CreateCategoryDto): Promise<Category> {
    await this.ensureNameAvailable(dto.name);
    return this.categories.save(
      this.categories.create({
        name: dto.name,
        description: dto.description ?? null,
        isActive: dto.isActive ?? true,
      }),
    );
  }

  findPublic(): Promise<Category[]> {
    return this.categories.find({
      where: { isActive: true },
      order: { name: 'ASC' },
    });
  }

  findAll(): Promise<Category[]> {
    return this.categories.find({ order: { name: 'ASC' } });
  }

  async findOne(id: number): Promise<Category> {
    const category = await this.categories.findOne({ where: { id } });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    return category;
  }

  async update(id: number, dto: UpdateCategoryDto): Promise<Category> {
    const category = await this.findOne(id);
    if (dto.name && dto.name !== category.name) {
      await this.ensureNameAvailable(dto.name);
      category.name = dto.name;
    }
    if (dto.description !== undefined) {
      category.description = dto.description;
    }
    if (dto.isActive !== undefined) {
      category.isActive = dto.isActive;
    }
    return this.categories.save(category);
  }

  async remove(id: number): Promise<void> {
    const category = await this.findOne(id);
    const used = await this.reports.count({
      where: { category: { id } },
    });
    if (used > 0) {
      throw new ConflictException(
        'Category is used by existing reports and cannot be deleted. Deactivate it instead.',
      );
    }
    await this.categories.remove(category);
  }

  private async ensureNameAvailable(name: string): Promise<void> {
    const existing = await this.categories.findOne({ where: { name } });
    if (existing) {
      throw new ConflictException('Category name already exists');
    }
  }
}
