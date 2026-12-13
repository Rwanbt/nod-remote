import type { IncomingMessage, ServerResponse } from 'node:http';

export function isLoopbackAddress(address?: string): boolean;
export function isLoopbackHost(host?: string): boolean;
export function escapeHtml(value: unknown): string;
export function parseCookies(header?: string): Map<string, string>;
export function readBody(request: IncomingMessage, limit?: number): Promise<string>;
export function readJson(request: IncomingMessage): Promise<unknown>;
export function sendJson(
  response: ServerResponse,
  status: number,
  body: unknown,
  headers?: Record<string, string>,
): void;
export function sendHtml(
  response: ServerResponse,
  status: number,
  html: string,
  headers?: Record<string, string>,
): void;
export function redirect(
  response: ServerResponse,
  location: string,
  headers?: Record<string, string>,
): void;
export function deviceLabel(userAgent?: string): string;
export function isAddress(value: string): boolean;
export function iconFile(root: string, name: unknown): string | undefined;
