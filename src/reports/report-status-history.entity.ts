import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ReportStatus } from '../common/enums/report-status.enum';
import { User } from '../users/user.entity';
import { Report } from './report.entity';

@Entity('report_status_histories')
export class ReportStatusHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'enum', enum: ReportStatus })
  status: ReportStatus;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @ManyToOne(() => Report, (report) => report.history, { onDelete: 'CASCADE' })
  report: Report;

  @ManyToOne(() => User, (user) => user.statusChanges, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  changedBy: User | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
