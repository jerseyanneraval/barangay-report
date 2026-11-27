import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Report } from '../reports/report.entity';

@Entity('attachments')
export class Attachment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'original_name', length: 255 })
  originalName: string;

  @Column({ name: 'stored_name', length: 255 })
  storedName: string;

  @Column({ name: 'mime_type', length: 80 })
  mimeType: string;

  @Column()
  size: number;

  @ManyToOne(() => Report, (report) => report.attachments, {
    onDelete: 'CASCADE',
  })
  report: Report;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
