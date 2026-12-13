import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../../environments/environment';

export const apiBaseUrlInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.url.startsWith('/api')) {
    const base_url = environment.api_base_url.replace(/\/+$/, '');
    return next(req.clone({ url: `${base_url}${req.url}` }));
  }
  return next(req);
};
