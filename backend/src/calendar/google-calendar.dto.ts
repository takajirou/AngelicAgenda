import {
  IsBoolean,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CalendarTweetParamsDto {
  @Matches(/^[0-9]{1,32}$/u)
  tweetId!: string;
}

export class RegisterCalendarEventDto {
  @Matches(/^(?:[a-f0-9]{64}|manual)$/u)
  candidateId!: string;

  @IsBoolean()
  reviewed!: boolean;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/u)
  startAt!: string;

  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/u)
  endAt!: string;

  @IsBoolean()
  allDay!: boolean;

  @IsString()
  @MaxLength(64)
  timeZone!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  location?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  details?: string;
}

export class GoogleCalendarCallbackDto {
  @Matches(/^[a-f0-9]{64}$/u)
  state!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4096)
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  error?: string;
}
