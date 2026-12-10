// Cloudflare Pages Functions：处理所有 /api/* 请求（泊岸客房管理工作台的后端）
import { handle } from '../../server/hotel.js';

export const onRequest = context => handle(context.request, context.env);
