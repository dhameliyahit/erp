import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const toast = inject(ToastService);
  const token = auth.token();

  const auth_req = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(auth_req).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 0) {
        toast.error('Unable to connect to server. Please check backend connection.');
      } else if (err.status === 401 && !req.url.includes('/api/auth/login')) {
        toast.warning('Session expired. Please sign in again.');
        auth.logout(true);
      } else if (err.status >= 500) {
        toast.error(err?.error?.message || 'Server error occurred. Please try again.');
      }
      return throwError(() => err);
    })
  );
};
