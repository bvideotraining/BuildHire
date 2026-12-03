import * as XLSX from 'xlsx';
import type { Lang } from '../data/productPlan';
import {
  buildInterviewExportFilename,
  buildInterviewMonitorExportRows,
  computeInterviewStatusDistribution,
  type InterviewChannelStatus,
  type InterviewMonitorDoc,
} from './interviewMonitorFirestore';

export interface ExportInterviewMonitorOptions {
  monitors: InterviewMonitorDoc[];
  lang: Lang;
  jobTitleFilter: string;
  channelFilter: 'ALL' | InterviewChannelStatus;
  dateFrom: string;
  dateTo: string;
}

export function exportInterviewMonitorsToXlsx(
  options: ExportInterviewMonitorOptions
): { filename: string; rowCount: number } {
  const rows = buildInterviewMonitorExportRows(options.monitors, options.lang);
  const workbook = XLSX.utils.book_new();

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 24 }, // Applicant Name
    { wch: 16 }, // Source
    { wch: 28 }, // Job Title
    { wch: 18 }, // Area
    { wch: 16 }, // Mobile No
    { wch: 22 }, // Stage
    { wch: 15 }, // Current Status
    { wch: 18 }, // Current Salary
    { wch: 18 }, // Expected Salary
    { wch: 14 }, // Interview Date
    { wch: 14 }, // Interview Time
    { wch: 22 }, // Decision
    { wch: 40 }, // Notes
  ];
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Interview Monitor');

  const distribution = computeInterviewStatusDistribution(options.monitors);
  const summaryRows = [
    {
      Metric: 'Exported Records',
      Value: options.monitors.length,
    },
    {
      Metric: 'Job Title Filter',
      Value: options.jobTitleFilter === 'ALL' ? 'All Job Titles' : options.jobTitleFilter,
    },
    {
      Metric: 'Status Filter',
      Value: options.channelFilter === 'ALL' ? 'All Statuses (Call / Online / Office)' : options.channelFilter,
    },
    {
      Metric: 'Date From',
      Value: options.dateFrom || 'Any',
    },
    {
      Metric: 'Date To',
      Value: options.dateTo || 'Any',
    },
    ...distribution.map((item) => ({
      Metric: `Status: ${item.labelEn}`,
      Value: `${item.count} (${item.percentage}%)`,
    })),
    {
      Metric: 'Generated At',
      Value: new Date().toISOString().slice(0, 16).replace('T', ' '),
    },
  ];
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 24 }, { wch: 36 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Report Summary');

  const filename = buildInterviewExportFilename({
    jobTitleFilter: options.jobTitleFilter,
    dateFrom: options.dateFrom,
    dateTo: options.dateTo,
  });

  XLSX.writeFile(workbook, filename);
  return { filename, rowCount: rows.length };
}
