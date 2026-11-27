import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import { photoUploadOptions } from '../common/photo-upload';
import { User } from '../users/user.entity';
import { CreateReportDto } from './dto/create-report.dto';
import { ListReportsQueryDto } from './dto/list-reports-query.dto';
import { UpdateReportDto } from './dto/update-report.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Public()
  @Post()
  @UseInterceptors(FileInterceptor('photo', photoUploadOptions))
  create(
    @Body() dto: CreateReportDto,
    @UploadedFile() photo?: Express.Multer.File,
  ) {
    return this.reportsService.create(dto, photo);
  }

  @Public()
  @Get('track/:reportCode')
  track(@Param('reportCode') reportCode: string) {
    return this.reportsService.findPublicByCode(reportCode);
  }

  @Get('summary')
  summary() {
    return this.reportsService.summary();
  }

  @Get('code/:reportCode')
  findByCode(@Param('reportCode') reportCode: string) {
    return this.reportsService.findStaffByCode(reportCode);
  }

  @Get()
  findAll(@Query() query: ListReportsQueryDto) {
    return this.reportsService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.reportsService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateReportDto) {
    return this.reportsService.update(id, dto);
  }

  @Roles(UserRole.ADMIN)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.reportsService.remove(id);
  }

  @Get(':id/history')
  history(@Param('id', ParseIntPipe) id: number) {
    return this.reportsService.findOne(id).then((report) => report.history);
  }

  @Post(':id/status')
  @HttpCode(HttpStatus.OK)
  changeStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStatusDto,
    @CurrentUser() staff: User,
  ) {
    return this.reportsService.changeStatus(id, dto, staff);
  }

  @Post(':id/attachments')
  @UseInterceptors(FileInterceptor('photo', photoUploadOptions))
  addAttachment(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() photo: Express.Multer.File,
  ) {
    return this.reportsService.addAttachment(id, photo);
  }

  @Get(':id/attachments')
  listAttachments(@Param('id', ParseIntPipe) id: number) {
    return this.reportsService.listAttachments(id);
  }
}
