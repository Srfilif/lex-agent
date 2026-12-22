import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';

// Filtro uniforme: conserva forma {statusCode, message} de Nest para HttpException
// y oculta detalles internos en 500s inesperados (sin cambiar contratos válidos).
// Los 500 inesperados se registran con traza: sin esto son invisibles en prod.
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse();
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const message =
        typeof body === 'string'
          ? body
          : ((body as Record<string, unknown>).message ?? exception.message);
      res.status(status).json({ statusCode: status, message });
      return;
    }
    let where = '?';
    try {
      const req = ctx.getRequest<{ method?: string; url?: string }>();
      if (req) where = `${req.method ?? '?'} ${req.url ?? '?'}`;
    } catch {
      // contexto no disponible: igual se registra
    }
    const err = exception instanceof Error ? exception : new Error(String(exception));
    this.logger.error(`500 ${where}: ${err.message}`, err.stack);
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
    });
  }
}
