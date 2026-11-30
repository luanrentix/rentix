import { IsString, MinLength } from 'class-validator';

export class DeleteCompanyDto {
  @IsString()
  @MinLength(1)
  companyName!: string;

  @IsString()
  confirmation!: string;
}
