import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  ValidateIf,
  IsString,
  Matches,
} from 'class-validator';
import {
  tweetFilterCategories,
  type TweetFilterCategory,
} from './tweet-filter.model.js';

export class UpdateTweetFilterSettingsDto {
  @IsBoolean()
  filteringEnabled!: boolean;

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  requireDate?: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(tweetFilterCategories.length)
  @ArrayUnique()
  @IsIn(tweetFilterCategories, { each: true })
  categories!: TweetFilterCategory[];
}

export class TweetFilterAccountParamsDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_]{1,15}$/)
  authorHandle!: string;
}
