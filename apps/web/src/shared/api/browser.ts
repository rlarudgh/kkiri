'use client';

import { createApiClient } from '@kkiri/api-client';
import { publicEnv } from '../config';

/** Browser API client: the session cookie travels with credentials: "include". */
export const api = createApiClient({ baseUrl: publicEnv.apiUrl, credentials: 'include' });
