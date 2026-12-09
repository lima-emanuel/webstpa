import { getMessages } from '../i18n/catalog';
import type { Locale } from '../i18n/types';
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { imageSource, type Report } from './report-model';

export async function downloadPdf(report: Report, diagram?: string, locale: Locale = 'en') {
  const m = getMessages(locale).reports;
  const number = new Intl.NumberFormat(locale);
  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([
    import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts')
  ]);
  const figures: Content[] = diagram ? [
    { text: m.diagram, style: 'section' }, { image: diagram, fit: [490, 570] }
  ] : [];
  const attachments: Content[] = (report.attachments ?? []).flatMap((attachment) => [
    { text: m.attachment(number.format(attachment.slot_order), attachment.filename), style: 'section' },
    { image: imageSource(attachment), fit: [490, 570] }
  ]);
  const content: Content[] = [
    { text: report.name, style: 'title' }, { text: report.project.name, style: 'project' },
    { text: report.project.description, margin: [0, 0, 0, 16] },
    ...figures,
    ...(!report.sections.length ? [{ text: m.emptyReport, italics: true }] : []),
    ...report.sections.flatMap((section): Content[] => [
      { text: section.title, style: 'section' },
      ...(section.records.length ? section.records.flatMap((record): Content[] => [
        { text: record.title, style: 'record' },
        ...record.lines.filter(Boolean).map((text) => ({ text, margin: [0, 1, 0, 2] as [number, number, number, number] }))
      ]) : [{ text: m.empty, italics: true }])
    ]),
    ...attachments
  ];
  const document: TDocumentDefinitions = {
    info: { title: `${report.project.name} — ${report.name}`, creator: 'WebSTPA' },
    content, pageSize: 'A4', pageMargins: [45, 45, 45, 48],
    defaultStyle: { fontSize: 9, lineHeight: 1.18 },
    styles: {
      title: { bold: true, fontSize: 23, color: '#12574d' },
      project: { bold: true, fontSize: 14, margin: [0, 4, 0, 8] },
      section: { bold: true, fontSize: 13, margin: [0, 16, 0, 5], color: '#12574d' },
      record: { bold: true, fontSize: 10, margin: [0, 6, 0, 1] }
    },
    footer: (page, count) => ({ text: `WebSTPA · ${number.format(page)} / ${number.format(count)}`, alignment: 'right', fontSize: 8, margin: [0, 12, 45, 0] })
  };
  const filename = `${report.project.name} - ${report.name}`.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 150);
  await new Promise<void>((resolve) => pdfMake.createPdf(document, undefined, undefined, fonts).download(`${filename}.pdf`, resolve));
}
