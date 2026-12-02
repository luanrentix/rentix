import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SystemFileType, SystemFileEntity } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class FilesService {
  constructor(private readonly prisma: PrismaService) {}

  private detectFileMime(buffer: Buffer) {
    if (
      buffer
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    )
      return 'image/png';
    if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])))
      return 'image/jpeg';
    if (
      buffer.subarray(0, 6).toString('ascii') === 'GIF87a' ||
      buffer.subarray(0, 6).toString('ascii') === 'GIF89a'
    )
      return 'image/gif';
    if (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    )
      return 'image/webp';
    if (buffer.subarray(0, 5).toString('ascii') === '%PDF-')
      return 'application/pdf';
    if (
      buffer
        .subarray(0, 8)
        .equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))
    )
      return 'application/x-cfb';

    // Arquivos Office modernos são contêineres ZIP. O tipo declarado ainda é
    // restrito abaixo para não aceitar ZIPs arbitrários como documentos.
    if (buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])))
      return 'application/zip';

    return null;
  }

  private validateUpload(file: Express.Multer.File, buffer: Buffer) {
    const detectedMime = this.detectFileMime(buffer);
    const declaredMime = (file.mimetype || '').toLowerCase();
    const officeMimes = new Set([
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ]);
    const legacyOfficeMimes = new Set([
      'application/msword',
      'application/vnd.ms-excel',
    ]);
    const looksLikeSafeSvg =
      declaredMime === 'image/svg+xml' &&
      /^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(buffer.toString('utf8')) &&
      !/<script\b|<foreignobject\b|\son\w+\s*=|javascript\s*:|@import\b/i.test(
        buffer.toString('utf8'),
      );

    if (
      (!detectedMime && !looksLikeSafeSvg) ||
      (detectedMime === 'application/zip' && !officeMimes.has(declaredMime)) ||
      (detectedMime === 'application/x-cfb' &&
        !legacyOfficeMimes.has(declaredMime)) ||
      (detectedMime !== null &&
        detectedMime !== 'application/zip' &&
        detectedMime !== 'application/x-cfb' &&
        detectedMime !== declaredMime)
    ) {
      throw new BadRequestException(
        'O conteúdo do arquivo não corresponde a um formato permitido.',
      );
    }

    return detectedMime === 'application/zip' ||
      detectedMime === 'application/x-cfb'
      ? declaredMime
      : looksLikeSafeSvg
        ? 'image/svg+xml'
        : detectedMime;
  }

  async uploadFile(
    companyId: string,
    entityType: SystemFileEntity,
    entityId: string,
    file: Express.Multer.File,
  ) {
    let fileBuffer: Buffer;
    if (file.buffer) {
      fileBuffer = file.buffer;
    } else if (file.path && fs.existsSync(file.path)) {
      fileBuffer = fs.readFileSync(file.path);
      try {
        fs.unlinkSync(file.path);
      } catch {
        /* ignore */
      }
    } else {
      throw new Error('Arquivo não encontrado para processamento.');
    }

    const mime = this.validateUpload(file, fileBuffer);
    if (!mime) {
      throw new BadRequestException('Formato de arquivo nÃ£o permitido.');
    }
    const type: SystemFileType = mime.startsWith('image/')
      ? 'IMAGE'
      : mime === 'application/pdf'
        ? 'PDF'
        : 'DOCUMENT';

    // Salvar permanentemente no banco de dados Supabase como Data URL (Base64)
    // Garantindo que nunca se perca em deploy, reinício ou migração de VPS
    const base64Content = fileBuffer.toString('base64');
    const dataUrl = `data:${mime};base64,${base64Content}`;

    const systemFile = await this.prisma.systemFile.create({
      data: {
        companyId,
        entityType,
        entityId,
        url: dataUrl,
        type,
        size: file.size,
        originalName: file.originalname,
      },
    });

    // Sincronizar com Pessoa (Foto de perfil / principal)
    if (entityType === 'PERSON' && type === 'IMAGE') {
      await this.prisma.person
        .update({
          where: { id: entityId },
          data: { photo: dataUrl },
        })
        .catch(() => null);
    }

    // Sincronizar com Bem/Ativo (Galeria de fotos do imóvel)
    if (entityType === 'PROPERTY' && type === 'IMAGE') {
      try {
        const prop = await this.prisma.property.findUnique({
          where: { id: entityId },
          select: { photos: true },
        });

        let currentPhotos: string[] = [];
        if (prop?.photos) {
          try {
            const parsed = JSON.parse(prop.photos);
            if (Array.isArray(parsed)) currentPhotos = parsed.filter(Boolean);
            else if (typeof parsed === 'string' && parsed)
              currentPhotos = [parsed];
          } catch {
            if (typeof prop.photos === 'string' && prop.photos) {
              currentPhotos = [prop.photos];
            }
          }
        }

        currentPhotos.push(dataUrl);

        await this.prisma.property.update({
          where: { id: entityId },
          data: { photos: JSON.stringify(currentPhotos) },
        });
      } catch {
        /* ignore */
      }
    }

    return systemFile;
  }

  async getFile(id: string, companyId: string) {
    const file = await this.prisma.systemFile.findFirst({
      where: { id, companyId },
    });
    if (!file) {
      throw new NotFoundException('File not found');
    }
    return file;
  }

  async deleteFile(id: string, companyId: string) {
    const file = await this.prisma.systemFile.findFirst({
      where: { id, companyId },
    });

    if (!file) {
      throw new NotFoundException('File not found');
    }

    // Se for foto de imóvel, remove da coluna fotos sincronizada
    if (file.entityType === 'PROPERTY') {
      try {
        const prop = await this.prisma.property.findUnique({
          where: { id: file.entityId },
          select: { photos: true },
        });

        if (prop?.photos) {
          let currentPhotos: string[] = [];
          try {
            const parsed = JSON.parse(prop.photos);
            if (Array.isArray(parsed)) currentPhotos = parsed.filter(Boolean);
          } catch {
            /* ignore */
          }
          currentPhotos = currentPhotos.filter((p) => p !== file.url);
          await this.prisma.property.update({
            where: { id: file.entityId },
            data: { photos: JSON.stringify(currentPhotos) },
          });
        }
      } catch {
        /* ignore */
      }
    }

    // Se for foto de pessoa, limpa se for a mesma
    if (file.entityType === 'PERSON') {
      try {
        const person = await this.prisma.person.findUnique({
          where: { id: file.entityId },
          select: { photo: true },
        });
        if (person?.photo === file.url) {
          await this.prisma.person.update({
            where: { id: file.entityId },
            data: { photo: null },
          });
        }
      } catch {
        /* ignore */
      }
    }

    // Se houver arquivo em disco legado
    if (file.url && file.url.startsWith('/uploads/')) {
      try {
        const fileName = path.basename(file.url);
        const filePath = path.join(
          process.cwd(),
          'uploads',
          companyId,
          fileName,
        );
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch {
        /* ignore */
      }
    }

    await this.prisma.systemFile.delete({
      where: { id },
    });

    return { success: true };
  }

  async listFilesByEntity(
    companyId: string,
    entityType: SystemFileEntity,
    entityId: string,
  ) {
    return this.prisma.systemFile.findMany({
      where: { companyId, entityType, entityId },
      orderBy: { createdAt: 'asc' },
    });
  }
}
