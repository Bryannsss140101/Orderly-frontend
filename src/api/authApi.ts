import { apiClient } from './client'
import type { AuthResponse, EmpresaRegistroRequest, LoginRequest, RegisterRequest, UsuarioResponse } from '../types/auth'

export async function login(data: LoginRequest): Promise<AuthResponse> {
  const response = await apiClient.post<AuthResponse>('/api/v1/auth/login', data)
  return response.data
}

export async function registrarEmpresa(data: EmpresaRegistroRequest): Promise<AuthResponse> {
  const response = await apiClient.post<AuthResponse>('/api/v1/auth/registro-empresa', data)
  return response.data
}

export async function getMe(): Promise<UsuarioResponse> {
  const response = await apiClient.get<UsuarioResponse>('/api/v1/auth/me')
  return response.data
}

export async function registerUser(data: RegisterRequest): Promise<UsuarioResponse> {
  const localId = data.localId ?? Number(localStorage.getItem('orderly_local_id'))
  const response = await apiClient.post<UsuarioResponse>('/api/v1/auth/register', { ...data, localId })
  return response.data
}
