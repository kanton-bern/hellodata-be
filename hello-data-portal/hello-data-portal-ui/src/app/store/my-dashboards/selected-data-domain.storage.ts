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

import {DataDomain} from "./my-dashboards.model";

export const SELECTED_DATA_DOMAIN_KEY = 'Selected_Data_Domain';
export const SELECTED_DATA_DOMAIN_OWNER_KEY = 'Selected_Data_Domain_Owner';

export function storeSelectedDataDomain(dataDomain: DataDomain | null): void {
  try {
    localStorage.setItem(SELECTED_DATA_DOMAIN_KEY, JSON.stringify(dataDomain));
  } catch (e) {
    console.debug('Could not store the selected data domain', e);
  }
}

export function readSelectedDataDomain(): DataDomain | null {
  try {
    const stored = localStorage.getItem(SELECTED_DATA_DOMAIN_KEY);
    return stored ? JSON.parse(stored) as DataDomain : null;
  } catch (e) {
    console.debug('Could not read the selected data domain', e);
    return null;
  }
}

export function clearSelectedDataDomain(): void {
  try {
    localStorage.removeItem(SELECTED_DATA_DOMAIN_KEY);
    localStorage.removeItem(SELECTED_DATA_DOMAIN_OWNER_KEY);
  } catch (e) {
    console.debug('Could not clear the selected data domain', e);
  }
}

/**
 * The selection lives in localStorage, which is shared by every user of the browser.
 * Forget it when a different user logs in, so they start with their own default.
 */
export function bindSelectedDataDomainToUser(userId: string | undefined | null): void {
  if (!userId) {
    return;
  }
  try {
    if (localStorage.getItem(SELECTED_DATA_DOMAIN_OWNER_KEY) !== userId) {
      localStorage.removeItem(SELECTED_DATA_DOMAIN_KEY);
      localStorage.setItem(SELECTED_DATA_DOMAIN_OWNER_KEY, userId);
    }
  } catch (e) {
    console.debug('Could not bind the selected data domain to the user', e);
  }
}
