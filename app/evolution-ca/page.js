"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import PilotageFrame from "../PilotageFrame";

const sb = createClient(
  "https://ldwgsogeqreywbqulqyj.supabase.co",
  "sb_publishable_heJuVcHJZcNkQm2w5Q2dIA_bUTPZTOE",
);
const MONTHS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];
const money = (value) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
const percent = (value) =>
  Number.isFinite(value)
    ? `${value >= 0 ? "+" : ""}${value.toLocaleString("fr-FR", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })} %`
    : "—";

async function fetchAll(table, select, order) {
  const all = [];
  const pageSize = 1000;

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await sb
      .from(table)
      .select(select)
      .order(order, { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) throw error;
    all.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }

  return all;
}

function periodDates(reference, mode) {
  const start =
    mode === "month"
      ? new Date(reference.getFullYear(), reference.getMonth(), 1)
      : new Date(reference.getFullYear(), 0, 1);
  const dates = [];

  for (
    const date = new Date(start);
    date <= reference;
    date.setDate(date.getDate() + 1)
  ) {
    dates.push(
      `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
    );
  }

  return dates;
}

function ComparisonChart({ years, monthly }) {
  const colors = ["#596743", "#c5ac74", "#667f91"];
  const values = monthly.flatMap(({ values }) =>
    years.map((year) => values[year]).filter(Number.isFinite),
  );
  const min = Math.min(0, ...values);
  const max = Math.max(1, ...values);
  const plot = { left: 86, right: 954, top: 20, bottom: 276 };
  const groupWidth = (plot.right - plot.left) / monthly.length;
  const barWidth = 15;
  const barGap = 3;
  const groupBarsWidth = years.length * barWidth + (years.length - 1) * barGap;
  const y = (value) => plot.bottom - ((value - min) / (max - min)) * (plot.bottom - plot.top);

  return (
    <>
      <div style={{ overflowX: "auto" }}>
        <svg
          viewBox="0 0 970 316"
          style={{ display: "block", width: "100%", minWidth: 760 }}
          role="img"
          aria-label="Chiffre d’affaires mensuel comparé sur trois années"
        >
          {[...new Set([min, min + (max - min) / 4, min + (max - min) / 2, min + (max - min) * .75, max, 0])].map((value) => (
            <g key={value}>
              <line x1={plot.left} x2={plot.right} y1={y(value)} y2={y(value)} stroke={value === 0 ? "#d9d8cd" : "#ebeae3"} />
              <text x={plot.left - 10} y={y(value) + 4} textAnchor="end" fontSize="11" fill="#5f665e">{money(value)}</text>
            </g>
          ))}
          {monthly.map(({ month, values }, index) => {
            const center = plot.left + groupWidth * (index + .5);
            return (
              <g key={month}>
                {years.map((year, yearIndex) => {
                  const value = values[year];
                  if (!Number.isFinite(value)) return null;
                  return (
                    <rect
                      key={year}
                      x={center - groupBarsWidth / 2 + yearIndex * (barWidth + barGap)}
                      y={Math.min(y(value), y(0))}
                      width={barWidth}
                      height={Math.abs(y(value) - y(0))}
                      rx="3"
                      fill={colors[yearIndex]}
                    >
                      <title>{month} {year} · {money(value)}</title>
                    </rect>
                  );
                })}
                <text x={center} y="300" textAnchor="middle" fontSize="12" fill="#5f665e">
                  {month.length > 4 ? month.slice(0, 3) + "." : month}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, paddingTop: 10, borderTop: "1px solid #e4e1d7" }}>
        {years.map((year, index) => (
          <span key={year}>
            <span aria-hidden="true" style={{ color: colors[index] }}>● </span>
            {index === 0 ? "N" : `N−${index}`} · {year}
          </span>
        ))}
      </div>
    </>
  );
}

export default function EvolutionCA() {
  const [user, setUser] = useState(undefined);
  const [establishments, setEstablishments] = useState([]);
  const [sales, setSales] = useState([]);
  const [vatLines, setVatLines] = useState([]);
  const [historical, setHistorical] = useState([]);
  const [selectedEstablishment, setSelectedEstablishment] = useState("all");
  const [mode, setMode] = useState("year");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const reference = useMemo(() => new Date(), []);
  const currentYear = reference.getFullYear();
  const years = [
    currentYear,
    currentYear - 1,
    currentYear - 2,
    currentYear - 3,
  ];

  useEffect(() => {
    sb.auth.getUser().then(({ data }) => setUser(data?.user || null));
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;

    Promise.all([
      sb.from("establishments").select("id,name").eq("active", true),
      fetchAll(
        "daily_sales",
        "id,establishment_id,business_date,lunch_sales_ht,dinner_sales_ht,lunch_covers,dinner_covers",
        "business_date",
      ),
      fetchAll(
        "daily_sale_vat_lines",
        "daily_sale_id,amount_ttc",
        "daily_sale_id",
      ),
      fetchAll(
        "historical_ca",
        "id,establishment_id,period_start,period_type,amount_ttc,covers,source_filename",
        "period_start",
      ),
    ])
      .then(([establishmentResult, saleRows, vatRows, historicalRows]) => {
        if (!active) return;
        if (establishmentResult.error) throw establishmentResult.error;
        setEstablishments(establishmentResult.data || []);
        setSales(saleRows);
        setVatLines(vatRows);
        setHistorical(historicalRows);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message || "Chargement impossible");
      })
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [user]);

  const report = useMemo(() => {
    const vatBySale = {};
    vatLines.forEach((line) => {
      vatBySale[line.daily_sale_id] =
        (vatBySale[line.daily_sale_id] || 0) + Number(line.amount_ttc || 0);
    });
    const liveRows = sales
      .filter(
        (sale) =>
          selectedEstablishment === "all" ||
          sale.establishment_id === selectedEstablishment,
      )
      .map((sale) => {
        const ht =
          Number(sale.lunch_sales_ht || 0) + Number(sale.dinner_sales_ht || 0);
        return {
          ...sale,
          ca: Object.prototype.hasOwnProperty.call(vatBySale, sale.id)
            ? vatBySale[sale.id]
            : ht,
          covers:
            Number(sale.lunch_covers || 0) + Number(sale.dinner_covers || 0),
        };
      });
    const historyRows = historical.filter(
      (row) =>
        selectedEstablishment === "all" ||
        row.establishment_id === selectedEstablishment,
    );
    const liveKeys = new Set(
      liveRows.map(
        (row) => `${row.establishment_id}|${String(row.business_date).slice(0, 10)}`,
      ),
    );
    const historicalDays = historyRows
      .filter((row) => row.period_type === "day")
      .filter(
        (row) =>
          !liveKeys.has(
            `${row.establishment_id}|${String(row.period_start).slice(0, 10)}`,
          ),
      )
      .map((row) => ({
        id: `history-${row.id}`,
        establishment_id: row.establishment_id,
        business_date: row.period_start,
        ca: Number(row.amount_ttc || 0),
        covers: Number(row.covers || 0),
        historical: true,
      }));
    const monthlyHistory = historyRows
      .filter((row) => row.period_type === "month")
      .map((row) => ({
        id: `history-${row.id}`,
        establishment_id: row.establishment_id,
        business_date: row.period_start,
        ca: Number(row.amount_ttc || 0),
        covers: Number(row.covers || 0),
        historical: true,
        historicalMonth: true,
      }));
    const monthlyKeys = new Set(
      monthlyHistory.map(
        (row) =>
          `${row.establishment_id}|${String(row.business_date).slice(0, 7)}`,
      ),
    );
    const dailyRows = [...liveRows, ...historicalDays];
    const normalized = dailyRows
      .filter(
        (row) =>
          !monthlyKeys.has(
            `${row.establishment_id}|${String(row.business_date).slice(0, 7)}`,
          ),
      )
      .concat(monthlyHistory);
    const annualTotals = {};
    historyRows
      .filter((row) => row.period_type === "year")
      .forEach((row) => {
        const year = Number(String(row.period_start).slice(0, 4));
        annualTotals[year] =
          (annualTotals[year] || 0) + Number(row.amount_ttc || 0);
      });
    const labels = periodDates(reference, mode);
    const stats = {};

    years.forEach((year) => {
      const isInPeriod = (sale) => {
        const date = String(sale.business_date || "");
        if (!date.startsWith(`${year}-`)) return false;
        const monthDay = date.slice(5, 10);
        if (
          mode === "month" &&
          monthDay.slice(0, 2) !== labels[0]?.slice(0, 2)
        ) {
          return false;
        }
        return labels.includes(monthDay);
      };
      const yearRows = normalized.filter(isInPeriod);

      const revenue = yearRows.reduce((sum, sale) => sum + sale.ca, 0);
      const covers = yearRows.reduce((sum, sale) => sum + sale.covers, 0);
      const hasMonthlyHistory = yearRows.some((sale) => sale.historicalMonth);
      const averageRows = (hasMonthlyHistory ? dailyRows.filter(isInPeriod) : yearRows)
        .filter((sale) => sale.ca > 0);
      const computedOpenUnits = new Set(
        averageRows
          .map((sale) => `${sale.establishment_id}|${sale.business_date}`),
      ).size;
      const openUnits = hasMonthlyHistory ? null : computedOpenUnits;
      stats[year] = {
        ca: revenue,
        covers,
        openUnits,
        average: computedOpenUnits
          ? (hasMonthlyHistory ? averageRows.reduce((sum, sale) => sum + sale.ca, 0) : revenue) / computedOpenUnits
          : null,
        detailedDays: hasMonthlyHistory ? computedOpenUnits : 0,
        ticket: covers ? revenue / covers : 0,
      };
    });

    const monthly = MONTHS.map((month, monthIndex) => {
      const values = {};
      years.forEach((year) => {
        if (monthIndex > reference.getMonth()) {
          values[year] = null;
          return;
        }
        values[year] = normalized
          .filter((sale) => {
            const date = String(sale.business_date || "");
            if (
              !date.startsWith(
                `${year}-${String(monthIndex + 1).padStart(2, "0")}`,
              )
            ) {
              return false;
            }
            return (
              monthIndex < reference.getMonth() ||
              Number(date.slice(8, 10)) <= reference.getDate()
            );
          })
          .reduce((sum, sale) => sum + sale.ca, 0);
      });
      return { month, values };
    });

    const priorFull = normalized
      .filter((sale) =>
        String(sale.business_date || "").startsWith(`${currentYear - 1}-`),
      )
      .reduce((sum, sale) => sum + sale.ca, 0);
    const projection =
      mode === "year" && stats[currentYear - 1].ca > 0 && priorFull > 0
        ? stats[currentYear].ca * (priorFull / stats[currentYear - 1].ca)
        : null;

    return { stats, monthly, projection, annualTotals };
  }, [
    sales,
    vatLines,
    historical,
    selectedEstablishment,
    mode,
    reference,
    currentYear,
  ]);

  if (user === undefined || (user && loading)) {
    return (
      <main>
        <section>
          <p>Chargement du comparatif…</p>
        </section>
      </main>
    );
  }

  if (!user) {
    return (
      <main>
        <section>
          <h2>Accès protégé</h2>
          <p>Connectez-vous d’abord à Maison Oddos.</p>
          <a href="/">
            <button>Retour à la connexion</button>
          </a>
        </section>
      </main>
    );
  }

  const current = report.stats[currentYear];
  const previous = report.stats[currentYear - 1];
  const gap = current.ca - previous.ca;
  const rate = previous.ca ? (gap / previous.ca) * 100 : null;

  return (
    <PilotageFrame
      current="evolution-ca"
      title="Évolution du chiffre d’affaires"
      subtitle="Comparaison des performances et des années précédentes."
    >
      <section>
        <div className="formCard" style={{ marginBottom: 22 }}>
          <div className="grid">
            <label>
              Établissement
              <select
                value={selectedEstablishment}
                onChange={(event) =>
                  setSelectedEstablishment(event.target.value)
                }
                style={{ width: "100%", padding: 11, marginTop: 6 }}
              >
                <option value="all">CONSOLIDÉ — Tous les établissements</option>
                {establishments.map((establishment) => (
                  <option key={establishment.id} value={establishment.id}>
                    {establishment.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div
            style={{
              display: "flex",
              gap: 10,
              flexWrap: "wrap",
              marginTop: 16,
            }}
          >
            <button
              className={mode === "year" ? "active" : ""}
              onClick={() => setMode("year")}
            >
              Cumul annuel à date
            </button>
            <button
              className={mode === "month" ? "active" : ""}
              onClick={() => setMode("month")}
            >
              Mois en cours
            </button>
          </div>
        </div>

        {error && (
          <p>
            <b>Erreur : {error}</b>
          </p>
        )}

        <div className="hero">
          <div>
            <span>
              CA TTC {mode === "year" ? "cumulé à date" : "du mois à date"}
            </span>
            <h2>{money(current.ca)}</h2>
            <small>
              Comparaison arrêtée au {reference.toLocaleDateString("fr-FR")}
            </small>
          </div>
          <div className="result">
            <span>Écart N / N−1</span>
            <strong>{previous.ca ? percent(rate) : "—"}</strong>
            <small>
              {previous.ca
                ? `${gap >= 0 ? "+" : ""}${money(gap)}`
                : "Historique absent"}
            </small>
          </div>
        </div>

        <div className="grid">
          <article className="card">
            <span>CA moyen / jour d’ouverture</span>
            <strong>
              {current.average == null ? "—" : money(current.average)}
            </strong>
            {current.detailedDays > 0 && (
              <small>Sur {current.detailedDays.toLocaleString("fr-FR")} jours avec ventes détaillées</small>
            )}
          </article>
          <article className="card">
            <span>Couverts</span>
            <strong>{current.covers.toLocaleString("fr-FR")}</strong>
          </article>
          <article className="card">
            <span>Ticket moyen TTC</span>
            <strong>{money(current.ticket)}</strong>
          </article>
          <article className="card">
            <span>Projection fin d’année</span>
            <strong>
              {report.projection ? money(report.projection) : "—"}
            </strong>
            <small>Selon la saisonnalité de N−1</small>
          </article>
        </div>

        <div className="formCard" style={{ marginTop: 22 }}>
          <h2>Chiffre d’affaires mois par mois</h2>
          <ComparisonChart years={years.slice(0, 3)} monthly={report.monthly} />
        </div>

        <h2 style={{ marginTop: 28 }}>Synthèse des quatre années</h2>
        <div className="table">
          <table>
            <thead>
              <tr>
                <th>Année</th>
                <th>CA TTC</th>
                <th>Évolution</th>
                <th>Écart</th>
                <th>Jours d’ouverture</th>
                <th>Couverts</th>
                <th>Ticket moyen</th>
              </tr>
            </thead>
            <tbody>
              {years.map((year, index) => {
                const value = report.stats[year];
                const comparison = report.stats[year - 1];
                const difference = value.ca - comparison?.ca;
                const evolution = comparison?.ca
                  ? (difference / comparison.ca) * 100
                  : null;
                return (
                  <tr key={year}>
                    <td>
                      <b>
                        {index === 0 ? "N" : `N−${index}`} · {year}
                      </b>
                    </td>
                    <td>{value.ca ? money(value.ca) : "—"}</td>
                    <td>{percent(evolution)}</td>
                    <td>
                      {comparison?.ca
                        ? `${difference >= 0 ? "+" : ""}${money(difference)}`
                        : "—"}
                    </td>
                    <td>{value.openUnits ?? "—"}</td>
                    <td>
                      {value.covers
                        ? value.covers.toLocaleString("fr-FR")
                        : "—"}
                    </td>
                    <td>{value.ticket ? money(value.ticket) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <h2 style={{ marginTop: 28 }}>Clôtures annuelles importées</h2>
        <div className="table">
          <table>
            <thead>
              <tr>
                <th>Année</th>
                <th>CA TTC annuel</th>
                <th>Évolution annuelle</th>
              </tr>
            </thead>
            <tbody>
              {years.map((year, index) => {
                const value = report.annualTotals[year] || 0;
                const previousAnnual = report.annualTotals[year - 1] || 0;
                const annualRate = previousAnnual
                  ? ((value - previousAnnual) / previousAnnual) * 100
                  : null;
                return (
                  <tr key={year}>
                    <td>
                      <b>
                        {index === 0 ? "N" : `N−${index}`} · {year}
                      </b>
                    </td>
                    <td>{value ? money(value) : "—"}</td>
                    <td>{value ? percent(annualRate) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {mode === "year" && (
          <>
            <h2 style={{ marginTop: 28 }}>Détail mensuel à date comparable</h2>
            <div className="table">
              <table>
                <thead>
                  <tr>
                    <th>Mois</th>
                    {years.map((year, index) => (
                      <th key={year}>
                        {index === 0 ? "N" : `N−${index}`} · {year}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.monthly.map((row) => (
                    <tr key={row.month}>
                      <td>
                        <b>{row.month}</b>
                      </td>
                      {years.map((year) => (
                        <td key={year}>
                          {row.values[year] == null
                            ? "—"
                            : row.values[year]
                              ? money(row.values[year])
                              : "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <p style={{ marginTop: 20 }}>
          <small>
            Le CA TTC provient des ventilations TVA des Z. Lorsqu’une ancienne
            journée ne possède pas de ventilation TVA, le montant saisi est
            utilisé. Les récapitulatifs historiques envoyés par e-mail
            complètent automatiquement les années précédentes sans créer de
            faux Z journalier.
          </small>
        </p>
      </section>

    </PilotageFrame>
  );
}
