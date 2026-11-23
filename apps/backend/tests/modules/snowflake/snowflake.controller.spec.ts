import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { SnowflakeController } from '../../../src/modules/snowflake/snowflake.controller';

describe('SnowflakeController', () => {
  it('decodes a valid Discord snowflake', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SnowflakeController],
    }).compile();

    const controller = moduleRef.get(SnowflakeController);
    const decoded = controller.decode('175928847299117063');

    expect(decoded.isoTimestamp).toBe('2016-04-30T11:18:25.796Z');
    expect(decoded.workerId).toBe(1);
    expect(decoded.increment).toBe(7);
  });

  it('throws BadRequestException for an invalid snowflake', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SnowflakeController],
    }).compile();

    const controller = moduleRef.get(SnowflakeController);
    expect(() => controller.decode('invalid')).toThrow(BadRequestException);
  });
});
