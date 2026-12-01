import { apiPath, apiRequest } from '@/lib/api/client';
import type {
  ProviderConfig,
  ProviderConfigUpdate,
  ProviderTestRequest,
  ProviderTestResponse,
} from '@/lib/api/types';

export function listProviders(): Promise<ProviderConfig[]> {
  return apiRequest<ProviderConfig[]>('/providers');
}

export function updateProviderConfig(
  providerId: string,
  payload: ProviderConfigUpdate,
): Promise<ProviderConfig> {
  return apiRequest<ProviderConfig>(apiPath('providers', providerId, 'config'), {
    method: 'PUT',
    body: payload,
    keepalive: true,
  });
}

export function deleteProviderConfig(providerId: string): Promise<void> {
  return apiRequest<void>(apiPath('providers', providerId, 'config'), {
    method: 'DELETE',
  });
}

export function testProvider(
  providerId: string,
  payload: ProviderTestRequest,
): Promise<ProviderTestResponse> {
  return apiRequest<ProviderTestResponse>(apiPath('providers', providerId, 'test'), {
    method: 'POST',
    body: payload,
  });
}
