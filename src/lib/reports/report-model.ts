import type { Project, Row } from '../domain/stpa-schema';

export type ReportRecord = { title: string; lines: string[] };
export type ReportSection = { title: string; records: ReportRecord[] };
export type Report = { name: string; project: Project; sections: ReportSection[]; attachments?: Row<'project_attachments'>[] };
export const line = (label: string, value?: string) => value ? `${label}: ${value}` : '';
export const imageSource = (image: Row<'project_attachments'>) => `data:${image.mime_type};base64,${image.data}`;
