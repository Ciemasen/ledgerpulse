import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Auth } from './auth';

const PUBLIC_AUTH_PATHS = ['/api/auth/demo-tenants', '/api/auth/demo-session'];

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const isApiRequest = req.url.startsWith('/api/');
  const isPublicAuth = PUBLIC_AUTH_PATHS.some((path) => req.url.startsWith(path));

  if (!isApiRequest || isPublicAuth) {
    return next(req);
  }

  const token = inject(Auth).token();
  if (!token) {
    return next(req);
  }

  const authorized = req.clone({
    setHeaders: {
      Authorization: `Bearer ${token}`,
    },
  });

  return next(authorized);
};
