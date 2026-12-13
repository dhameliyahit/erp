import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { UserRole } from '../models/erp.models';
import { AuthService } from '../services/auth.service';

export function roleGuard(...allowed_roles: UserRole[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    const current_role = auth.role();

    if (!current_role) {
      return router.createUrlTree(['/login']);
    }

    if (allowed_roles.includes(current_role)) {
      return true;
    }

    return router.createUrlTree([auth.default_home_route(current_role)]);
  };
}
