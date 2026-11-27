import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { UserRole } from '../common/enums/user-role.enum';
import { Category } from '../categories/category.entity';
import { User } from '../users/user.entity';

const DEFAULT_CATEGORIES = [
  {
    name: 'Uncollected Garbage',
    description: 'Trash that was not collected on schedule.',
  },
  {
    name: 'Broken Streetlights',
    description: 'Streetlights that are out, flickering, or damaged.',
  },
  {
    name: 'Damaged Roads',
    description: 'Potholes, cracks, and other road damage.',
  },
  {
    name: 'Damaged Public Facilities',
    description: 'Damage to halls, courts, waiting sheds, and similar facilities.',
  },
];

@Injectable()
export class SeedService implements OnModuleInit {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(Category)
    private readonly categories: Repository<Category>,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    if ((await this.users.count()) === 0) {
      const email = this.config
        .getOrThrow<string>('ADMIN_EMAIL')
        .trim()
        .toLowerCase();
      const password = this.config.getOrThrow<string>('ADMIN_PASSWORD');
      const fullName = this.config.get<string>('ADMIN_NAME') ?? 'Barangay Admin';
      await this.users.save(
        this.users.create({
          fullName,
          email,
          passwordHash: await bcrypt.hash(password, 10),
          role: UserRole.ADMIN,
          isActive: true,
        }),
      );
      this.logger.log(`Seeded admin account ${email}`);
    }

    if ((await this.categories.count()) === 0) {
      await this.categories.save(
        DEFAULT_CATEGORIES.map((category) =>
          this.categories.create({ ...category, isActive: true }),
        ),
      );
      this.logger.log('Seeded issue categories');
    }
  }
}
