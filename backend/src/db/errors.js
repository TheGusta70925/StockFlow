export class AppError extends Error {
  constructor({ statusCode, code, message, details = null }) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function mapPgError(err) {
  if (!err || typeof err !== 'object') {
    return null;
  }

  switch (err.code) {
    case '23505':
      return new AppError({
        statusCode: 409,
        code: 'DUPLICATE_RESOURCE',
        message: 'Recurso já cadastrado.',
        details: err.constraint ? { constraint: err.constraint } : null,
      });
    case '23503':
      return new AppError({
        statusCode: 409,
        code: 'ENTITY_HAS_ACTIVE_DEPENDENCIES',
        message: 'Operação bloqueada por referência ativa.',
        details: err.constraint ? { constraint: err.constraint } : null,
      });
    case '23514': {
      const isBalanceTable =
        err.table === 'inventory_balances' ||
        (typeof err.constraint === 'string' && err.constraint.includes('balance'));
      if (isBalanceTable) {
        return new AppError({
          statusCode: 409,
          code: 'INSUFFICIENT_STOCK',
          message: 'Violação de integridade de saldo.',
          details: err.constraint ? { constraint: err.constraint } : null,
        });
      }
      return new AppError({
        statusCode: 422,
        code: 'UNPROCESSABLE_BUSINESS_RULE',
        message: 'Regra de integridade violada.',
        details: err.constraint ? { constraint: err.constraint } : null,
      });
    }
    case '55P03':
    case '40P01':
      return new AppError({
        statusCode: 503,
        code: 'LOCK_TIMEOUT',
        message: 'Contenção temporária no banco de dados. Tente novamente.',
      });
    case 'ECONNREFUSED':
    case '57P01':
    case '08006':
      return new AppError({
        statusCode: 503,
        code: 'SERVICE_UNAVAILABLE',
        message: 'Banco de dados indisponível.',
      });
    default:
      return null;
  }
}

