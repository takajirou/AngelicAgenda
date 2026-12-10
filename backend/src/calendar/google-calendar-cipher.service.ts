import { Injectable } from '@nestjs/common';
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from 'node:crypto';
import { SecretService } from '../security/secret.service.js';

@Injectable()
export class GoogleCalendarCipherService {
  constructor(private readonly secrets: SecretService) {}

  encrypt(userId: string, plaintext: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key(), iv);
    cipher.setAAD(Buffer.from(`google-calendar:${userId}`));
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    return JSON.stringify({
      v: 1,
      iv: iv.toString('base64url'),
      ciphertext: ciphertext.toString('base64url'),
      tag: cipher.getAuthTag().toString('base64url'),
    });
  }

  decrypt(userId: string, encoded: string): string {
    const envelope: unknown = JSON.parse(encoded);
    if (!envelope || typeof envelope !== 'object')
      throw new Error('Invalid Google credentials envelope');
    const value = envelope as Record<string, unknown>;
    if (
      value.v !== 1 ||
      typeof value.iv !== 'string' ||
      typeof value.ciphertext !== 'string' ||
      typeof value.tag !== 'string'
    )
      throw new Error('Invalid Google credentials envelope');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.key(),
      Buffer.from(value.iv, 'base64url'),
    );
    decipher.setAAD(Buffer.from(`google-calendar:${userId}`));
    decipher.setAuthTag(Buffer.from(value.tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(value.ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }

  private key(): Buffer {
    // X連携と同じマスターキーから、用途の異なる暗号鍵を分離して導出する。
    return createHmac('sha256', this.secrets.xSessionEncryptionKey())
      .update('google-calendar-encryption-v1')
      .digest();
  }
}
