import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ReportStatus } from '../common/enums/report-status.enum';
import { Category } from '../categories/category.entity';
import { User } from '../users/user.entity';
import { Attachment } from '../attachments/attachment.entity';
import { ReportStatusHistory } from './report-status-history.entity';

@Entity('reports')
@Index(['status'])
export class Report {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'report_code', unique: true, length: 16 })
  reportCode: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ length: 255 })
  location: string;

  @Column({ type: 'enum', enum: ReportStatus, default: ReportStatus.SUBMITTED })
  status: ReportStatus;

  @Column({ name: 'staff_notes', type: 'text', nullable: true })
  staffNotes: string | null;

  @ManyToOne(() => Category, (category) => category.reports, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  category: Category;

  @ManyToOne(() => User, (user) => user.verifiedReports, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  verifiedBy: User | null;

  @OneToMany(() => Attachment, (attachment) => attachment.report)
  attachments: Attachment[];

  @OneToMany(() => ReportStatusHistory, (history) => history.report)
  history: ReportStatusHistory[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
