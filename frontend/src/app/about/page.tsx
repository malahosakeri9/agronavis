'use client';

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Award, BookMarked, Cpu, GraduationCap, Layers, ShieldCheck, Users } from 'lucide-react';
import { SYNOPSIS_REPORT_DATA } from '@/lib/reportData';

export default function AboutProjectReportPage() {
  const { t } = useTranslation();
  const [surveyFilter, setSurveyFilter] = useState('');
  const d = SYNOPSIS_REPORT_DATA;

  const filteredSurvey = d.literatureSurveyTable21.filter(
    (row) =>
      !surveyFilter.trim() ||
      row.study.toLowerCase().includes(surveyFilter.toLowerCase()) ||
      row.methodology.toLowerCase().includes(surveyFilter.toLowerCase()) ||
      row.keyLimitation.toLowerCase().includes(surveyFilter.toLowerCase())
  );

  return (
    <div className="space-y-8">
      {/* Academic Cover Header */}
      <header className="rounded-3xl border border-agro-300 bg-gradient-to-br from-agro-900 via-agro-800 to-agro-700 p-6 sm:p-8 text-white shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-agro-100">
          <span>{d.university}</span>
          <span className="rounded-full bg-white/15 px-3 py-1">
            {d.courseTitle} • {d.academicYear} • Date: {d.submissionDate}
          </span>
        </div>
        <div>
          <p className="text-sm font-bold text-harvest-300">
            {d.institution} ({d.affiliation})
          </p>
          <p className="text-xs text-agro-100">{d.department}</p>
        </div>
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wide text-agro-200">{t('about.title')}</p>
          <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">{d.projectTitle}</h1>
          <p className="text-sm sm:text-base font-semibold text-agro-100">{d.alternateTitle}</p>
          <p className="text-xs text-agro-200">{t('about.subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          {d.sdgs.map((s) => (
            <span
              key={s.code}
              className="rounded-xl bg-white/15 border border-white/20 px-3 py-1.5 text-xs font-bold"
            >
              {s.code}: {s.title}
            </span>
          ))}
        </div>
      </header>

      {/* Batch 10 Associates & Faculty */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-3xl border border-agro-200 bg-white p-6 shadow-sm space-y-3">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-agro-900">
            <Users className="h-5 w-5 text-agro-700" />
            Project Associates ({d.batchNo})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {d.associates.map((member, idx) => (
              <div
                key={member.usn}
                className="rounded-2xl border border-agro-100 bg-agro-50 p-3.5 text-xs"
              >
                <p className="font-extrabold text-agro-900">
                  {idx + 1}. {member.name}
                </p>
                <p className="font-mono font-semibold text-agro-700 mt-0.5">{member.usn}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-3xl border border-agro-200 bg-white p-6 shadow-sm space-y-3">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-agro-900">
            <GraduationCap className="h-5 w-5 text-agro-700" />
            Faculty Guidance & Institutional Leadership
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {d.faculty.map((fac) => (
              <div
                key={fac.role}
                className="rounded-2xl border border-earth-100 bg-earth-50 p-3.5 text-xs"
              >
                <p className="text-[11px] font-bold uppercase text-agro-700">{fac.role}</p>
                <p className="font-extrabold text-earth-900 mt-0.5">{fac.name}</p>
                <p className="text-earth-700">{fac.title}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SDG Impact */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {d.sdgs.map((s) => (
          <div key={s.code} className="rounded-2xl border border-agro-200 bg-white p-5 shadow-sm">
            <span className="inline-flex items-center gap-1 rounded-lg bg-agro-700 px-2.5 py-1 text-xs font-extrabold text-white">
              <Award className="h-3.5 w-3.5" />
              {s.code} — {s.title}
            </span>
            <p className="mt-2.5 text-xs text-earth-800 leading-relaxed">{s.impact}</p>
          </div>
        ))}
      </section>

      {/* Abstract, Motivation, Problem Statement & Objectives */}
      <section className="rounded-3xl border border-agro-200 bg-white p-6 shadow-sm space-y-5">
        <div>
          <h2 className="text-lg font-extrabold text-agro-900">1. Abstract, Background & Motivation</h2>
          <p className="mt-2 text-sm text-earth-800 leading-relaxed">{d.abstract}</p>
          <ul className="mt-3 list-disc pl-5 space-y-1 text-xs text-earth-800">
            {d.motivationPoints.map((pt) => (
              <li key={pt}>{pt}</li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl bg-agro-50 border border-agro-200 p-4">
          <h3 className="text-sm font-extrabold text-agro-900">Problem Statement</h3>
          <p className="mt-1 text-xs sm:text-sm text-earth-900 leading-relaxed">
            {d.problemStatement}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-2">
            <h3 className="text-sm font-extrabold text-earth-900">4 Key Research Gaps Identified</h3>
            <ol className="list-decimal pl-4 space-y-1.5 text-xs text-earth-800">
              {d.researchGaps.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ol>
          </div>

          <div className="rounded-2xl border border-agro-200 bg-white p-4 space-y-2">
            <h3 className="text-sm font-extrabold text-agro-900">5 Core Project Objectives</h3>
            <ol className="list-decimal pl-4 space-y-1.5 text-xs text-earth-800">
              {d.objectives.map((obj) => (
                <li key={obj}>{obj}</li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* Literature Survey Table 2.1 */}
      <section className="rounded-3xl border border-agro-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-agro-900">
            <BookMarked className="h-5 w-5 text-agro-700" />
            2. Literature Survey & Comparison (Table 2.1)
          </h2>
          <input
            type="search"
            value={surveyFilter}
            onChange={(e) => setSurveyFilter(e.target.value)}
            placeholder="Filter studies..."
            className="rounded-xl border border-agro-200 px-3 py-1.5 text-xs"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-agro-50 text-agro-900 border-b border-agro-200">
                <th className="p-3 font-extrabold">Study / Reference</th>
                <th className="p-3 font-extrabold">Methodology & Models</th>
                <th className="p-3 font-extrabold">Dataset / Scope</th>
                <th className="p-3 font-extrabold">Key Limitation / Advantage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-agro-100">
              {filteredSurvey.map((row) => (
                <tr
                  key={row.study}
                  className={
                    row.study.includes('Proposed') ? 'bg-agro-50 font-semibold' : 'hover:bg-earth-50'
                  }
                >
                  <td className="p-3 font-bold text-agro-900 whitespace-nowrap">{row.study}</td>
                  <td className="p-3 text-earth-800">{row.methodology}</td>
                  <td className="p-3 text-earth-800">{row.datasetScope}</td>
                  <td className="p-3 text-earth-800">{row.keyLimitation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Methodology & Architecture Tables 3.1 & 3.2 */}
      <section className="space-y-5">
        <div className="rounded-3xl border border-agro-200 bg-white p-6 shadow-sm space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-agro-900">
            <Layers className="h-5 w-5 text-agro-700" />
            3. System Architecture (Table 3.1)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-agro-50 text-agro-900 border-b border-agro-200">
                  <th className="p-3 font-extrabold">Architectural Tier</th>
                  <th className="p-3 font-extrabold">Technologies</th>
                  <th className="p-3 font-extrabold">Core Responsibilities</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-agro-100">
                {d.architectureTable31.map((row) => (
                  <tr key={row.layer}>
                    <td className="p-3 font-bold text-agro-900">{row.layer}</td>
                    <td className="p-3 text-earth-800">{row.technologies}</td>
                    <td className="p-3 text-earth-800">{row.responsibilities}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-3xl border border-agro-200 bg-white p-6 shadow-sm space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-agro-900">
            <ShieldCheck className="h-5 w-5 text-agro-700" />
            6-Stage Crop Disease Detection Pipeline (Table 3.2)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-agro-50 text-agro-900 border-b border-agro-200">
                  <th className="p-3 font-extrabold">Stage</th>
                  <th className="p-3 font-extrabold">Pipeline Step</th>
                  <th className="p-3 font-extrabold">Technical Implementation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-agro-100">
                {d.pipelineTable32.map((row) => (
                  <tr key={row.stage}>
                    <td className="p-3 font-bold text-agro-800 whitespace-nowrap">{row.stage}</td>
                    <td className="p-3 font-bold text-earth-900">{row.step}</td>
                    <td className="p-3 text-earth-800">{row.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Hardware & Software Requirements Tables 4.1 & 4.2 */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-3xl border border-agro-200 bg-white p-6 shadow-sm space-y-3">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-agro-900">
            <Cpu className="h-5 w-5 text-agro-700" />
            4.1 Hardware Requirements (Table 4.1)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-agro-50 text-agro-900 border-b border-agro-200">
                  <th className="p-2.5 font-extrabold">Environment</th>
                  <th className="p-2.5 font-extrabold">CPU</th>
                  <th className="p-2.5 font-extrabold">RAM</th>
                  <th className="p-2.5 font-extrabold">Camera / Network</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-agro-100">
                {d.hardwareTable41.map((h) => (
                  <tr key={h.tier}>
                    <td className="p-2.5 font-bold text-agro-900">{h.tier}</td>
                    <td className="p-2.5">{h.processor}</td>
                    <td className="p-2.5">{h.ram}</td>
                    <td className="p-2.5">
                      {h.camera} • {h.network}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-3xl border border-agro-200 bg-white p-6 shadow-sm space-y-3">
          <h2 className="text-base font-extrabold text-agro-900">
            4.2 Software Stack Specifications (Table 4.2)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-agro-50 text-agro-900 border-b border-agro-200">
                  <th className="p-2.5 font-extrabold">Layer</th>
                  <th className="p-2.5 font-extrabold">Exact Versions & Libraries</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-agro-100">
                {d.softwareTable42.map((sw) => (
                  <tr key={sw.component}>
                    <td className="p-2.5 font-bold text-agro-900 whitespace-nowrap">{sw.component}</td>
                    <td className="p-2.5 text-earth-800">{sw.specification}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* References [1]-[21] */}
      <section className="rounded-3xl border border-agro-200 bg-white p-6 shadow-sm space-y-3">
        <h2 className="text-lg font-extrabold text-agro-900">5. References ([1]–[21])</h2>
        <ol className="space-y-1.5 text-xs text-earth-800 leading-relaxed">
          {d.references.map((ref) => (
            <li key={ref}>{ref}</li>
          ))}
        </ol>
      </section>
    </div>
  );
}
