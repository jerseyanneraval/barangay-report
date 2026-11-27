import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { UserRole } from '../common/enums/user-role.enum';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User } from './user.entity';

export type SafeUser = {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

  toSafe(user: User): SafeUser {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  async create(dto: CreateUserDto): Promise<SafeUser> {
    const existing = await this.users.findOne({ where: { email: dto.email } });
    if (existing) {
      throw new ConflictException('Email is already in use');
    }
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.users.save(
      this.users.create({
        fullName: dto.fullName,
        email: dto.email,
        passwordHash,
        role: dto.role,
        isActive: true,
      }),
    );
    return this.toSafe(user);
  }

  async findAll(): Promise<SafeUser[]> {
    const users = await this.users.find({ order: { id: 'ASC' } });
    return users.map((user) => this.toSafe(user));
  }

  async findOne(id: number): Promise<SafeUser> {
    return this.toSafe(await this.getActiveRecord(id));
  }

  async findEntity(id: number): Promise<User> {
    return this.getActiveRecord(id);
  }

  async findByEmailWithPassword(email: string): Promise<User | null> {
    return this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();
  }

  async update(id: number, dto: UpdateUserDto): Promise<SafeUser> {
    const user = await this.getActiveRecord(id);
    if (dto.email && dto.email !== user.email) {
      const existing = await this.users.findOne({
        where: { email: dto.email },
      });
      if (existing) {
        throw new ConflictException('Email is already in use');
      }
      user.email = dto.email;
    }
    if (dto.fullName !== undefined) {
      user.fullName = dto.fullName;
    }
    if (dto.role !== undefined) {
      user.role = dto.role;
    }
    if (dto.isActive !== undefined) {
      user.isActive = dto.isActive;
    }
    if (dto.password) {
      user.passwordHash = await bcrypt.hash(dto.password, 10);
    }
    const saved = await this.users.save(user);
    return this.toSafe(saved);
  }

  async remove(id: number, actorId: number): Promise<void> {
    if (id === actorId) {
      throw new ConflictException('You cannot delete your own account');
    }
    const user = await this.getActiveRecord(id);
    if (user.role === UserRole.ADMIN) {
      const adminCount = await this.users.count({
        where: { role: UserRole.ADMIN },
      });
      if (adminCount <= 1) {
        throw new ConflictException(
          'The last administrator account cannot be deleted',
        );
      }
    }
    await this.users.remove(user);
  }

  private async getActiveRecord(id: number): Promise<User> {
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id })
      .getOne();
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }
}
