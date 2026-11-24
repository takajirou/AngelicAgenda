import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Put,
  UseGuards,
} from '@nestjs/common';
import { AppAuthGuard } from '../auth/app-auth.guard.js';
import type { AppUser } from '../auth/auth.model.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import {
  TweetFilterAccountParamsDto,
  UpdateTweetFilterSettingsDto,
} from './tweet-filter-settings.dto.js';
import type {
  TweetFilterAccountSettings,
  TweetFilterSettings,
} from './tweet-filter.model.js';
import { TweetFilterSettingsService } from './tweet-filter-settings.service.js';

@Controller('tweet-filter-settings')
@UseGuards(AppAuthGuard)
export class TweetFilterSettingsController {
  constructor(private readonly settingsService: TweetFilterSettingsService) {}

  @Get()
  get(@CurrentUser() user: AppUser): Promise<TweetFilterSettings> {
    return this.settingsService.get(user.id);
  }

  @Get('accounts')
  listAccounts(
    @CurrentUser() user: AppUser,
  ): Promise<TweetFilterAccountSettings[]> {
    return this.settingsService.listAccounts(user.id);
  }

  @Put()
  save(
    @CurrentUser() user: AppUser,
    @Body() settings: UpdateTweetFilterSettingsDto,
  ): Promise<TweetFilterSettings> {
    return this.settingsService.save(user.id, settings);
  }

  @Put('accounts/:authorHandle')
  saveAccount(
    @CurrentUser() user: AppUser,
    @Param() params: TweetFilterAccountParamsDto,
    @Body() settings: UpdateTweetFilterSettingsDto,
  ): Promise<TweetFilterSettings> {
    return this.settingsService.saveAccount(
      user.id,
      params.authorHandle,
      settings,
    );
  }

  @Delete('accounts/:authorHandle')
  @HttpCode(204)
  deleteAccount(
    @CurrentUser() user: AppUser,
    @Param() params: TweetFilterAccountParamsDto,
  ): Promise<void> {
    return this.settingsService.deleteAccount(user.id, params.authorHandle);
  }
}
