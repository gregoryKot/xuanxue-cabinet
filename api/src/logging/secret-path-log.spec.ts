// Гейт токена записи без входа (ADR-0204): настоящий запрос через Nest + nestjs-pino
// + buildPinoHttpOptions, в строке лога токена нет НИГДЕ. Регрессия ревью: токен
// утекал через `req.params.splat` (nestjs-pino висит на `/api/{*splat}`), а проверка
// смотрела только `req.url`.
import {
  Controller,
  Get,
  Module,
  Param,
  Post,
  type INestApplication,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { Writable } from 'stream';
import { buildPinoHttpOptions } from './logging.module';

const TOKEN = 'SECRETTOKEN_abcdefghijklmnopqrstu';
const lines: string[] = [];
const sink = new Writable({
  write(chunk: Buffer, _encoding, done) {
    lines.push(chunk.toString());
    done();
  },
});

@Controller('public/recordings')
class ProbeController {
  @Get(':token')
  get(@Param('token') token: string): { length: number } {
    return { length: token.length };
  }

  @Get(':token/video')
  video(@Param('token') token: string): { length: number } {
    return { length: token.length };
  }

  // Счётчики воспроизведения (ADR-0206) — POST по тому же токену в пути.
  @Post(':token/play-events')
  playEvents(@Param('token') token: string): { length: number } {
    return { length: token.length };
  }

  @Get(':token/video/poster')
  poster(@Param('token') token: string): { length: number } {
    return { length: token.length };
  }
}

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: [buildPinoHttpOptions('production', 'info'), sink],
    }),
  ],
  controllers: [ProbeController],
})
class ProbeModule {}

describe('токен записи без входа в строке лога запроса', () => {
  let app: INestApplication;
  let base: string;

  beforeAll(async () => {
    app = await NestFactory.create(ProbeModule, { logger: false });
    app.setGlobalPrefix('api');
    await app.listen(0, '127.0.0.1');
    base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    lines.length = 0;
  });

  it.each([
    `/api/public/recordings/${TOKEN}`,
    `/api/public/recordings/${TOKEN}/`,
    `/api/public/recordings/${TOKEN}/video`,
    `/api/public/recordings/${TOKEN}/video/poster`,
    `/api/public/recordings/${TOKEN}/video?download=1`,
    `/API/Public/Recordings/${TOKEN}`,
  ])('%s — токена нет во всей строке', async (path) => {
    const res = await fetch(`${base}${path}`);
    expect(res.status).toBe(200);
    await new Promise((resolve) => setImmediate(resolve));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line).not.toContain(TOKEN);
  });

  it('POST …/play-events — токена нет во всей строке', async () => {
    const res = await fetch(`${base}/api/public/recordings/${TOKEN}/play-events`, {
      method: 'POST',
    });
    expect(res.status).toBe(201);
    await new Promise((resolve) => setImmediate(resolve));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line).not.toContain(TOKEN);
  });
});
