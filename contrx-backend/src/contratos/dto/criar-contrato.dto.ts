import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class CriarContratoDto {
  @IsUUID()
  propertyId: string;

  @IsUUID()
  tenantId: string;

  @IsString()
  startDate: string;

  @IsString()
  endDate: string;

  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0.01)
  rentValue: number;

  @IsOptional()
  @IsBoolean()
  isTemporaryRental?: boolean;

  @IsOptional()
  @IsString()
  checkInTime?: string;

  @IsOptional()
  @IsString()
  checkOutTime?: string;
}
