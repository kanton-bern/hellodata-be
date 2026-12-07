///
/// Copyright © 2024, Kanton Bern
/// All rights reserved.
///
/// Redistribution and use in source and binary forms, with or without
/// modification, are permitted provided that the following conditions are met:
///     * Redistributions of source code must retain the above copyright
///       notice, this list of conditions and the following disclaimer.
///     * Redistributions in binary form must reproduce the above copyright
///       notice, this list of conditions and the following disclaimer in the
///       documentation and/or other materials provided with the distribution.
///     * Neither the name of the <organization> nor the
///       names of its contributors may be used to endorse or promote products
///       derived from this software without specific prior written permission.
///
/// THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
/// ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
/// WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
/// DISCLAIMED. IN NO EVENT SHALL <COPYRIGHT HOLDER> BE LIABLE FOR ANY
/// DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
/// (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
/// LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND
/// ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
/// (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
/// SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
///


import {ComponentFixture, TestBed} from '@angular/core/testing';
import {beforeEach, describe, expect, it, jest} from '@jest/globals';
import {of, Subject} from 'rxjs';
import {Action} from '@ngrx/store';
import {provideMockActions} from '@ngrx/effects/testing';
import {TranslocoTestingModule} from '@jsverse/transloco';
import {UserAuditHistoryComponent} from './user-audit-history.component';
import {UsersManagementService} from '../../../../../store/users-management/users-management.service';
import {UserAuditLog} from '../../../../../store/users-management/users-management.model';
import {updateUserRolesSuccess} from '../../../../../store/users-management/users-management.action';

describe('UserAuditHistoryComponent', () => {
  let component: UserAuditHistoryComponent;
  let fixture: ComponentFixture<UserAuditHistoryComponent>;
  let actions$: Subject<Action>;

  const entry: UserAuditLog = {
    id: '1',
    occurredAt: '2026-01-02T10:00:00+01:00',
    actorId: null,
    actorEmail: null,
    targetUserId: 'u1',
    targetEmail: 'u1@example.com',
    action: 'ROLES_CHANGED',
    source: 'BATCH',
    contextKey: 'ctx',
    contextName: 'Context',
    changes: [
      {field: 'role', contextKey: 'ctx', contextName: 'Context', before: null, after: 'DATA_DOMAIN_VIEWER'},
      {field: 'dashboards', contextKey: null, contextName: null, before: ['a', 'b'], after: []}
    ]
  };

  const mockService = {
    getUserAuditLog: jest.fn((_userId: string, _page: number, _size: number, _search?: string, _codes?: string[]) => of({content: [entry], totalElements: 1, totalPages: 1, number: 0, size: 20}))
  };

  beforeEach(() => {
    mockService.getUserAuditLog.mockClear();
    actions$ = new Subject<Action>();
    TestBed.configureTestingModule({
      providers: [{provide: UsersManagementService, useValue: mockService}, provideMockActions(() => actions$)],
      imports: [
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              '@History source BATCH': 'Batch',
              '@History field role': 'Role',
              '@History field dashboards': 'Dashboards',
              '@History field enabled': 'Aktiviert',
              '@History action USER_ENABLED': 'Benutzer aktiviert',
              '@Search': 'Search'
            }
          },
          translocoConfig: {availableLangs: ['en'], defaultLang: 'en'},
          preloadLangs: true
        }),
        UserAuditHistoryComponent
      ]
    });
    fixture = TestBed.createComponent(UserAuditHistoryComponent);
    component = fixture.componentInstance;
    component.userId = 'u1';
  });

  it('should load the first page of the audit log', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    expect(mockService.getUserAuditLog).toHaveBeenCalledWith('u1', 0, 20, '', []);
    expect(component.entries).toEqual([entry]);
    expect(component.totalRecords).toBe(1);
  });

  it('should request the right page on lazy load', async () => {
    component.load({first: 40, rows: 20});
    await Promise.resolve();
    expect(mockService.getUserAuditLog).toHaveBeenCalledWith('u1', 2, 20, '', []);
  });

  it('should reload the first page after the user was saved', () => {
    fixture.detectChanges();
    component.first = 40;
    mockService.getUserAuditLog.mockClear();

    actions$.next(updateUserRolesSuccess());

    expect(component.first).toBe(0);
    expect(mockService.getUserAuditLog).toHaveBeenCalledWith('u1', 0, 20, '', []);
  });

  it('should hide the paginator when there are no entries', async () => {
    mockService.getUserAuditLog.mockReturnValueOnce(of({content: [], totalElements: 0, totalPages: 0, number: 0, size: 20}));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.p-paginator')).toBeNull();
  });

  it('should show the paginator when there are entries', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.p-paginator')).not.toBeNull();
  });

  it('should show the changes without a domain in the row and the domains in cards when the row is expanded', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const row: HTMLElement = fixture.nativeElement.querySelector('tbody tr');
    expect(row.querySelector('.change-line strong')?.textContent).toBe('Dashboards');
    expect(row.querySelector('.change-domains')?.textContent?.trim()).toBe('Context');
    expect(fixture.nativeElement.querySelector('.change-card')).toBeNull();

    (row.querySelector('.change-toggle button') as HTMLElement).click();
    fixture.detectChanges();
    const card: HTMLElement = fixture.nativeElement.querySelector('.change-card');
    expect(card.querySelector('.change-domain')?.textContent?.trim()).toBe('Context');
    const line = card.querySelector('.change-line') as HTMLElement;
    expect(line.querySelector('strong')?.textContent).toBe('Role');
    expect(line.getAttribute('aria-label')).toBe('Role: - -> DATA_DOMAIN_VIEWER');
    expect(line.querySelector('.change-before')?.textContent?.trim()).toBe('-');
    expect(Array.from(line.querySelectorAll('.change-after .p-tag'), t => t.textContent?.trim())).toEqual(['DATA_DOMAIN_VIEWER']);
    expect(fixture.nativeElement.querySelector('tbody .change-domains')).toBeNull();
  });

  const c = (field: string, contextKey: string | null, contextName: string | null, before: string | null, after: string | null) =>
    ({field, contextKey, contextName, before, after});

  it('should group the changes: without a domain, the business domain role, then each data domain with its role first', () => {
    const groups = component.groupedChanges({
      ...entry, changes: [
        c('dashboards', 'dd2', 'Showcase', 'x', null),
        c('dashboards', 'dd1', 'Demo', 'y', null),
        c('enabled', null, null, 'false', 'true'),
        c('role', 'bd', 'HelloDATA', 'NONE', 'BUSINESS_DOMAIN_ADMIN'),
        c('role', 'dd1', 'Demo', 'DATA_DOMAIN_ADMIN', 'DATA_DOMAIN_VIEWER'),
        c('role', 'dd2', 'Showcase', 'DATA_DOMAIN_ADMIN', 'DATA_DOMAIN_VIEWER'),
      ]
    });
    expect(groups.map(g => [g.domain, ...g.changes.map(ch => ch.field)])).toEqual([
      [null, 'enabled'],
      ['HelloDATA', 'role'],
      ['Demo', 'role', 'dashboards'],
      ['Showcase', 'role', 'dashboards'],
    ]);
  });

  it('should order the changes of a card: role, dashboard groups, dashboards, RLS roles, comment permissions', () => {
    // the backend stores them sorted by the technical field name
    const groups = component.groupedChanges({
      ...entry, changes: ['commentPermissions', 'dashboardGroups', 'dashboards', 'rlsRoles', 'role']
        .map(field => c(field, 'dd1', 'Demo', null, 'x'))
    });
    expect(groups[0].changes.map(ch => ch.field)).toEqual(['role', 'dashboardGroups', 'dashboards', 'rlsRoles', 'commentPermissions']);
  });

  it('should leave out the dashboard access a domain lost when its new role sees every dashboard', () => {
    const groups = component.groupedChanges({
      ...entry, changes: [
        c('role', 'dd1', 'Demo', 'DATA_DOMAIN_BUSINESS_SPECIALIST', 'DATA_DOMAIN_ADMIN'),
        c('dashboardGroups', 'dd1', 'Demo', 'demo', null),
        c('dashboards', 'dd1', 'Demo', 'x', null),
        c('rlsRoles', 'dd1', 'Demo', 'RLS_02', null),
        c('commentPermissions', 'dd1', 'Demo', null, 'READ'),
        c('role', 'dd2', 'Showcase', 'DATA_DOMAIN_VIEWER', 'DATA_DOMAIN_EDITOR'),
        c('dashboards', 'dd2', 'Showcase', 'y', null),
        c('role', 'dd3', 'Test', 'DATA_DOMAIN_ADMIN', 'DATA_DOMAIN_VIEWER'),
        c('dashboards', 'dd3', 'Test', null, 'z'),
      ]
    });
    expect(groups.map(g => [g.domain, ...g.changes.map(ch => ch.field)])).toEqual([
      ['Demo', 'role', 'commentPermissions'],
      ['Showcase', 'role'],
      ['Test', 'role', 'dashboards'],
    ]);
  });

  it('should show only the domain cards that contain the search, or all when none does', () => {
    const changes = [
      c('role', 'bd', 'HelloDATA Development', 'BUSINESS_DOMAIN_ADMIN', 'NONE'),
      c('role', 'dd1', 'Demo', 'DATA_DOMAIN_ADMIN', 'DATA_DOMAIN_VIEWER'),
      c('dashboardGroups', 'dd1', 'Demo', null, 'Testgruppe Designsensor'),
      c('role', 'dd2', 'Showcase', 'DATA_DOMAIN_ADMIN', 'DATA_DOMAIN_VIEWER'),
    ];
    mockService.getUserAuditLog.mockReturnValueOnce(of({content: [{...entry, changes}], totalElements: 1, totalPages: 1, number: 0, size: 20}));
    component.search = 'test';
    component.refresh();
    expect(component.domainGroups(component.entries[0]).map(g => g.domain)).toEqual(['Demo']);

    // found by the actor or the action: every card
    mockService.getUserAuditLog.mockReturnValueOnce(of({content: [{...entry, changes}], totalElements: 1, totalPages: 1, number: 0, size: 20}));
    component.search = 'batch';
    component.refresh();
    expect(component.domainGroups(component.entries[0]).map(g => g.domain)).toEqual(['HelloDATA Development', 'Demo', 'Showcase']);
  });

  it('should leave out the business domain group when its role did not change', () => {
    const groups = component.groupedChanges({...entry, changes: [c('role', 'dd1', 'Demo', 'NONE', 'DATA_DOMAIN_VIEWER')]});
    expect(groups.map(g => [g.domain, g.businessDomain])).toEqual([['Demo', false]]);
  });

  it('should expand the entries with domain changes on "Expand all" and remember it', () => {
    localStorage.removeItem('user-audit-history-all-expanded');
    component.entries = [entry, {...entry, id: '2', changes: [c('enabled', null, null, 'false', 'true')]}];
    component.toggleExpandAll();
    expect(component.allExpanded).toBe(true);
    expect(component.expandedRows).toEqual({'1': true});
    expect(localStorage.getItem('user-audit-history-all-expanded')).toBe('true');
    component.toggleExpandAll();
    expect(component.expandedRows).toEqual({});
    expect(localStorage.getItem('user-audit-history-all-expanded')).toBe('false');
  });

  it('should list the changed domains for the collapsed row', () => {
    expect(component.domainSummary({...entry, changes: [
      c('role', 'dd2', 'Showcase', 'NONE', 'DATA_DOMAIN_VIEWER'),
      c('role', 'dd1', 'Demo', 'NONE', 'DATA_DOMAIN_VIEWER'),
      c('enabled', null, null, 'false', 'true'),
    ]})).toBe('Demo, Showcase');
  });

  it('should send the codes whose translated label contains the search', () => {
    expect(component.matchingCodes('aktiv').sort()).toEqual(['USER_ENABLED', 'enabled']);
    expect(component.matchingCodes('BATCH')).toEqual(['BATCH']);
    expect(component.matchingCodes('  ')).toEqual([]);
  });

  it('should search the first page after typing stops and again without the search when it is cleared', async () => {
    jest.useFakeTimers();
    try {
      component.ngOnInit();
      component.first = 40;
      component.search = ' Rol ';
      component.onSearchInput(component.search);
      jest.advanceTimersByTime(299);
      expect(mockService.getUserAuditLog).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);
      expect(component.first).toBe(0);
      expect(mockService.getUserAuditLog).toHaveBeenCalledWith('u1', 0, 20, 'Rol', ['role']);

      component.clearSearch();
      jest.advanceTimersByTime(300);
      expect(component.search).toBe('');
      expect(mockService.getUserAuditLog).toHaveBeenLastCalledWith('u1', 0, 20, '', []);
    } finally {
      jest.useRealTimers();
    }
  });

  it('should show no change lines for a created user', () => {
    expect(component.visibleChanges({...entry, action: 'USER_CREATED'})).toEqual([]);
    expect(component.visibleChanges(entry)).toEqual(entry.changes);
  });

  it('should use the translated source when there is no actor', () => {
    expect(component.who(entry)).toBe('Batch');
    expect(component.who({...entry, actorEmail: 'a@example.com'})).toBe('a@example.com');
  });

  it('should format changes', () => {
    expect(component.formatChange(entry.changes[0])).toBe('Role [Context]: - -> DATA_DOMAIN_VIEWER');
    expect(component.formatChange(entry.changes[1])).toBe('Dashboards: a, b -> -');
  });

  it('should show the values as tags, removed ones red, added ones green and kept ones grey', () => {
    const change = {field: 'dashboards', contextKey: null, contextName: null, before: ['a', 'b'], after: ['b', 'c']};
    expect(component.beforeTags(change)).toEqual([{value: 'a', severity: 'danger'}, {value: 'b', severity: 'secondary'}]);
    expect(component.afterTags(change)).toEqual([{value: 'b', severity: 'secondary'}, {value: 'c', severity: 'success'}]);
    expect(component.afterTags({...change, after: null})).toEqual([]);
    expect(component.beforeTags({...change, before: true as any})).toEqual([{value: 'true', severity: 'danger'}]);
  });
});
