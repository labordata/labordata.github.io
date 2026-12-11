---
title: The CPS is very likely wrong about both the level and trend of unionization 
layout: post
description: Union members increasingly misreport their membership. 
reactive: true
---

The Current Population Survey is the main source for data about union density. The data
ultimately comes from a two-part question asked as part of the monthly survey.

1. "On this job, are you a member of a labor union or of an employee association similar to a union?"
2. "On this job, are you covered by a union or employee association contract?"


The second question is only 
asked if the respondent says no to the membership question. 

The first question goes into CPS's measure of union membership. The first and second go into
CPS's measure of coverage by a collective bargaining agreement.

There are real reasons to think that there is substantial and growing under-reporting for both
questions.

```js
const data = await fetch("/assets/data/union-underreporting.json", {
  cache: "no-cache",
}).then((r) => r.json());
const postal = data.postal;
const postalMembersTruth = data.postal_members_truth;
const yearly = data.yearly;
const rail = yearly.filter((d) => d.grp === "rail");
const [railLo, railHi] = data.rail_tau;
```

```js
display(
  Plot.plot({
    title: "Union membership and coverage, 1983–2025",
    caption:
      "Share of wage and salary workers who say they are union members, and who say they are members or covered by a union contract. Monthly CPS outgoing rotation groups.",
    height: 300,
    y: {
      label: "share of wage and salary workers",
      grid: true,
      tickFormat: ".0%",
      domain: [0, 0.25],
    },
    x: { label: null, tickFormat: "d" },
    color: {
      legend: true,
      domain: ["covered", "members"],
      range: ["#2c7fb8", "#c0392b"],
    },
    marks: [
      Plot.ruleY([0]),
      Plot.lineY(data.overall, {
        x: "year",
        y: "covered",
        stroke: () => "covered",
        strokeWidth: 2,
      }),
      Plot.lineY(data.overall, {
        x: "year",
        y: "members",
        stroke: () => "members",
        strokeWidth: 2,
      }),
    ],
  }),
);
```

## Under-Reporting of Known Rates
For certain industries and occupations, we know the true rate to within a few percentage points:
postal workers; railroad engineers and conductors; or workers excluded from the NLRA without state-level
bargaining rights. 

For these groups, the consistent pattern is under-reporting of unionization, and almost no sign
of over-reporting.

| Group | True share union | Source | CPS, covered | CPS, members | Respondents |
|---|---|---|---|---|---|
| Postal clerks, carriers and mail handlers | about 97–99% in bargaining units; about 84% members | USPS headcounts; postal unions' reports of active members | 71.7% | 66.9% | 2,073 |
| Railroad engineers and conductors | about 92–95%, nearly all members | union-shop agreements under the Railway Labor Act; Class I employment | 74.5% | 72.4% | 410 |
| Farmworkers in states with no farm contracts | about 0 | outside the National Labor Relations Act | 1.5% | 1.3% | 3,434 |
| Private household workers (not home care) | about 0 | outside the National Labor Relations Act | 1.4% | 1.1% | 2,152 |
| Programmers in computer services | about 0 | essentially nonunion occupation | 1.3% | 0.7% | 7,880 |
| Accountants and consultants | about 0 | essentially nonunion occupation | 1.2% | 0.7% | 7,629 |


## Increasing Under-Reporting

If the under-reporting were consistent over time, then that might only affect the estimated
level of union density, but for the industries where there is a known rate, under-reporting
has substantially increased in the past 40 years.


```js
display(
  Plot.plot({
    title: "Postal clerks, carriers and mail handlers",
    caption:
      "The band is the share in bargaining units from USPS headcounts. Dots are single years of the CPS; lines are three-year averages. The squares are membership from the postal unions' reports.",
    height: 320,
    y: {
      label: "share union",
      grid: true,
      tickFormat: ".0%",
      domain: [0.5, 1],
    },
    x: { label: null, tickFormat: "d" },
    color: {
      legend: true,
      domain: [
        "covered (CPS)",
        "members (CPS)",
        "true coverage",
        "true members",
      ],
      range: ["#2c7fb8", "#c0392b", "#9ecae1", "#c0392b"],
    },
    marks: [
      Plot.areaY(postal, {
        x: "year",
        y1: "tau_lo",
        y2: "tau_hi",
        fill: "#9ecae1",
        fillOpacity: 0.6,
      }),
      Plot.dot(postal, {
        x: "year",
        y: "covered",
        fill: "#2c7fb8",
        r: 2,
        fillOpacity: 0.5,
      }),
      Plot.lineY(
        postal,
        Plot.windowY(
          { k: 3 },
          { x: "year", y: "covered", stroke: "#2c7fb8", strokeWidth: 2 },
        ),
      ),
      Plot.dot(postal, {
        x: "year",
        y: "members",
        fill: "#c0392b",
        r: 2,
        fillOpacity: 0.5,
      }),
      Plot.lineY(
        postal,
        Plot.windowY(
          { k: 3 },
          { x: "year", y: "members", stroke: "#c0392b", strokeWidth: 2 },
        ),
      ),
      Plot.dot(postalMembersTruth, {
        x: "year",
        y: "true_members_cell",
        symbol: "square",
        stroke: "#c0392b",
        r: 5,
      }),
    ],
  }),
);
```

```js
display(
  Plot.plot({
    title: "Railroad engineers and conductors",
    caption:
      "The band is our estimate of the true share covered: union-shop agreements cover Class I and Amtrak crews, and short lines are partly union. Dots are single years of the CPS; the line is a three-year average.",
    height: 300,
    y: {
      label: "share covered",
      grid: true,
      tickFormat: ".0%",
      domain: [0.5, 1],
    },
    x: { label: null, tickFormat: "d" },
    marks: [
      Plot.rectY([{}], {
        x1: 1983,
        x2: 2025,
        y1: railLo,
        y2: railHi,
        fill: "#9ecae1",
        fillOpacity: 0.6,
      }),
      Plot.dot(rail, {
        x: "year",
        y: "covered",
        fill: "#2c7fb8",
        r: 2,
        fillOpacity: 0.5,
      }),
      Plot.lineY(
        rail,
        Plot.windowY(
          { k: 3 },
          { x: "year", y: "covered", stroke: "#2c7fb8", strokeWidth: 2 },
        ),
      ),
    ],
  }),
);
```

## How Much Does It Matter?

If the increased rate of under-reporting seen in postal and rail workers was consistent across
all union workers, then about 20% of the decline in CPS's measures of union density since the 1980s could be
due to under-reporting.

I don't really think that's credible, but I don't really think CPS's estimate is credible now
either. We need better measures for the progress of the labor movement.

```js
const cf = data.counterfactual.flatMap((d) => [
  { year: d.year, rate: d.covered, measure: "covered", kind: "CPS" },
  {
    year: d.year,
    rate: d.covered_cf,
    measure: "covered",
    kind: "if under-reporting had not grown",
  },
  { year: d.year, rate: d.members, measure: "members", kind: "CPS" },
  {
    year: d.year,
    rate: d.members_cf,
    measure: "members",
    kind: "if under-reporting had not grown",
  },
]);
display(
  Plot.plot({
    title:
      "Union membership and coverage, as reported and without the growth in under-reporting",
    caption:
      "Solid lines are the CPS. Dashed lines remove the rise in under-reporting seen among postal workers and railroad engineers and conductors since 1983–87, assuming the same rise for all union workers. An illustration, not an estimate.",
    height: 320,
    y: {
      label: "share of wage and salary workers",
      grid: true,
      tickFormat: ".0%",
      domain: [0, 0.25],
    },
    x: { label: null, tickFormat: "d" },
    color: {
      legend: true,
      domain: ["covered", "members"],
      range: ["#2c7fb8", "#c0392b"],
    },
    marks: [
      Plot.ruleY([0]),
      Plot.lineY(
        cf.filter((d) => d.kind === "CPS"),
        {
          x: "year",
          y: "rate",
          stroke: "measure",
          z: "measure",
          strokeWidth: 2,
        },
      ),
      Plot.lineY(
        cf.filter((d) => d.kind !== "CPS"),
        {
          x: "year",
          y: "rate",
          stroke: "measure",
          z: "measure",
          strokeWidth: 2,
          strokeDasharray: "5,4",
        },
      ),
    ],
  }),
);
```
