import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { ErpUser, LoginResponse, UserRole } from '../models/erp.models';

const TOKEN_KEY = 'rutvik_erp_token';
const USER_KEY = 'rutvik_erp_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _token = signal<string | null>(localStorage.getItem(TOKEN_KEY));
  private readonly _user = signal<ErpUser | null>(this.read_stored_user());

  readonly token = this._token.asReadonly();
  readonly user = this._user.asReadonly();
  readonly is_authenticated = computed(() => Boolean(this._token() && this._user()));
  readonly role = computed<UserRole | null>(() => this._user()?.role ?? null);

  login(email: string, password: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>('/api/auth/login', { email, password }).pipe(
      tap((res) => {
        this._token.set(res.token);
        this._user.set(res.user);
        localStorage.setItem(TOKEN_KEY, res.token);
        localStorage.setItem(USER_KEY, JSON.stringify(res.user));
      })
    );
  }

  refresh_me(): Observable<{ user: ErpUser }> {
    return this.http.get<{ user: ErpUser }>('/api/auth/me').pipe(
      tap((res) => {
        this._user.set(res.user);
        localStorage.setItem(USER_KEY, JSON.stringify(res.user));
      })
    );
  }

  update_stored_organization(org: ErpUser['organization']): void {
    const current = this._user();
    if (!current) return;
    const next_user: ErpUser = { ...current, organization: org };
    this._user.set(next_user);
    localStorage.setItem(USER_KEY, JSON.stringify(next_user));
  }

  default_home_route(role: UserRole | null = this.role()): string {
    switch (role) {
      case 'super_admin':
        return '/admin/dashboard';
      case 'owner':
        return '/owner/dashboard';
      case 'employee':
        return '/employee/workspace';
      default:
        return '/login';
    }
  }

  logout(redirect = true): void {
    this._token.set(null);
    this._user.set(null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    if (redirect) {
      this.router.navigate(['/login']);
    }
  }

  private read_stored_user(): ErpUser | null {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as ErpUser) : null;
    } catch {
      return null;
    }
  }
}
