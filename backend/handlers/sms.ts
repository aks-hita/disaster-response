import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { docClient, TABLE_NAME, geohash } from '../lib/db.js';

const sqs = new SQSClient({});
const cors = { 'Access-Control-Allow-Origin': '*' };
const res = (code: number, body: unknown): APIGatewayProxyResult =>
  ({ statusCode: code, headers: cors, body: JSON.stringify(body) });

function parsePayload(event: APIGatewayProxyEvent): { from: string; text: string } {
  const raw = event.body || '';
  if (raw.trim().startsWith('{')) {
    const json = JSON.parse(raw);
    return { from: json.From || json.from || 'unknown', text: json.Body || json.text || '' };
  }
  const params = new URLSearchParams(raw);
  return { from: params.get('From') || 'unknown', text: params.get('Body') || '' };
}

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const { from, text } = parsePayload(event);
    const parts = text.trim().split(/\s+/);
    const cmd = (parts[0] || '').toUpperCase();
    const now = new Date().toISOString();

    if (cmd === 'INC' && parts.length >= 6) {
      const [, typeRaw, sevRaw, latRaw, lngRaw, ...descParts] = parts;
      const lat = Number(latRaw), lng = Number(lngRaw);
      const severity = Math.min(5, Math.max(1, Number(sevRaw) || 3));
      if (Number.isNaN(lat) || Number.isNaN(lng)) return res(400, { message: 'Invalid lat/lng' });

      const id = crypto.randomUUID();
      const type = typeRaw.toLowerCase();
      const item = {
        pk: `INCIDENT#${id}`, sk: 'METADATA', id, type, severity,
        description: descParts.join(' '), lat, lng, status: 'Reported', verified: false,
        reportedBy: `sms:${from}`, onSiteContact: { name: 'SMS Reporter', phone: from },
        createdAt: now, updatedAt: now,
        gsi1pk: type, gsi1sk: String(severity), gsi2pk: 'Reported', gsi2sk: now, gsi3pk: geohash(lat, lng),
      };
      await docClient.send(new PutCommand({ TableName: TABLE_NAME, Item: item }));
      return res(201, { ok: true, id, message: `Logged ${type} L${severity} (${id.slice(0, 8)})` });
    }

    if (cmd === 'REQ' && parts.length >= 5) {
      const [, itemRaw, qtyRaw, latRaw, lngRaw] = parts;
      const lat = Number(latRaw), lng = Number(lngRaw);
      const quantity = Math.max(1, Number(qtyRaw) || 10);
      if (Number.isNaN(lat) || Number.isNaN(lng)) return res(400, { message: 'Invalid lat/lng' });

      const id = crypto.randomUUID();
      const itemName = itemRaw.toLowerCase();
      const record = {
        pk: `SUPPLY_REQ#${id}`, sk: 'METADATA', id, item: itemName, quantity, fulfilledQty: 0,
        contributions: [], lat, lng, urgency: 'high', status: 'Open',
        onSiteContact: { name: 'SMS Requester', phone: from },
        createdAt: now, gsi4pk: itemName, gsi4sk: 'Open', gsi3pk: geohash(lat, lng),
      };
      await docClient.send(new PutCommand({ TableName: TABLE_NAME, Item: record }));
      await sqs.send(new SendMessageCommand({
        QueueUrl: process.env.MATCH_QUEUE_URL!, MessageBody: JSON.stringify({ requestId: id }),
      }));
      return res(201, { ok: true, id, message: `Logged REQ ${itemName} x${quantity} (${id.slice(0, 8)})` });
    }

    return res(400, {
      message: 'Format: "INC <type> <1-5> <lat> <lng> <desc>" or "REQ <item> <qty> <lat> <lng>"',
    });
  } catch (err: any) {
    console.error(err);
    return res(500, { message: err.message });
  }
};
