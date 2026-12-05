import { Module } from '@nestjs/common';
import { EnvironmentsController } from './environments.controller';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';

@Module({
  controllers: [ProjectsController, EnvironmentsController],
  providers: [ProjectsService],
})
export class ProjectsModule {}
