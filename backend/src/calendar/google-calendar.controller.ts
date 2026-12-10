import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AppAuthGuard } from '../auth/app-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AppUser } from '../auth/auth.model.js';
import {
  CalendarTweetParamsDto,
  GoogleCalendarCallbackDto,
  RegisterCalendarEventDto,
} from './google-calendar.dto.js';
import { GoogleCalendarService } from './google-calendar.service.js';

@Controller('integrations/google-calendar')
export class GoogleCalendarController {
  constructor(private readonly service: GoogleCalendarService) {}

  @Get('status')
  @UseGuards(AppAuthGuard)
  @Header('Cache-Control', 'no-store')
  status(@CurrentUser() user: AppUser) {
    return this.service.status(user.id);
  }

  @Post('authorize')
  @HttpCode(200)
  @UseGuards(AppAuthGuard)
  @Header('Cache-Control', 'no-store')
  authorize(@CurrentUser() user: AppUser) {
    return this.service.startAuthorization(user.id);
  }

  @Get('callback')
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  async callback(
    @Query() query: GoogleCalendarCallbackDto,
    @Res() response: Response,
  ) {
    response.redirect(
      302,
      await this.service.finishAuthorization(
        query.state,
        query.code,
        query.error,
      ),
    );
  }

  @Post('tweets/:tweetId/events')
  @HttpCode(200)
  @UseGuards(AppAuthGuard)
  register(
    @CurrentUser() user: AppUser,
    @Param() params: CalendarTweetParamsDto,
    @Body() body: RegisterCalendarEventDto,
  ) {
    return this.service.register(user.id, params.tweetId, body);
  }

  @Delete('connection')
  @HttpCode(200)
  @UseGuards(AppAuthGuard)
  disconnect(@CurrentUser() user: AppUser) {
    return this.service.disconnect(user.id);
  }
}
