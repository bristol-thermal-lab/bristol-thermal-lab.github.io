---
title: Methanol reformate in an HT-PEM fuel cell
description: Interactive model of a methanol steam reformer feeding a high-temperature PEM fuel cell, with CO poisoning of the anode, hydrogen dilution along the channel and the heat balance of the reformer, cell and burner.
---

# {% include icon.html icon="fa-solid fa-cube" %}Methanol reformate in an HT-PEM fuel cell

A methanol steam reformer makes a wet gas of roughly two-thirds hydrogen and one-fifth CO₂, with some steam, a little unconverted methanol and up to a few per cent CO.
A fuel cell with a phosphoric-acid-doped PBI membrane at 140–200 °C can take this gas directly, without the shift and preferential-oxidation stages a Nafion cell needs, because CO binds much more weakly to platinum when it is hot.
This page couples a methanol steam reformer with measured three-reaction kinetics to the calibrated cell model of the [HT-PEM fuel cell page]({{ '/fuelcell/' | relative_url }}). It asks how much voltage the reformate costs, how that depends on cell temperature and CO, and whether the cell's waste heat and the anode off-gas can run the reformer, with heat left over for hot water.

<style>
  #reformate-htpem { margin: 26px 0 10px; }
  #reformate-htpem:empty::before { content: "Loading the reformer and cell model…"; color: var(--gray); font-family: var(--code); font-size: 12px; }
  #reformate-htpem .rh-ctl [hidden] { display: none; }
  #reformate-htpem .rh-grid { display: grid; grid-template-columns: 290px 1fr; gap: 22px; text-align: left; }
  #reformate-htpem .rh-ctl { display: grid; gap: 6px; align-content: start; font-family: var(--code); font-size: 12px; color: var(--gray); }
  #reformate-htpem .rh-ctl label { display: grid; }
  #reformate-htpem .rh-ctl output { float: right; color: var(--text); }
  #reformate-htpem .rh-ctl input[type="range"] { width: 100%; accent-color: var(--primary); }
  #reformate-htpem .rh-ctl select { width: 100%; margin-top: 2px; padding: 4px; font: inherit; color: var(--text); background: var(--background, transparent); border: 1px solid var(--light-gray); border-radius: 4px; }
  #reformate-htpem .rh-ctl .rh-chk { display: block; margin-top: 6px; }
  #reformate-htpem .rh-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  #reformate-htpem .rh-card { background: var(--panel, transparent); border: 1px solid var(--light-gray); border-radius: 8px; padding: 8px 12px; font-family: var(--code); }
  #reformate-htpem .rh-card span { display: block; font-size: 11px; color: var(--gray); text-transform: uppercase; letter-spacing: 0.5px; }
  #reformate-htpem .rh-card b { display: block; font-size: 20px; font-weight: normal; color: var(--text); }
  #reformate-htpem .rh-card small { font-size: 11px; color: var(--gray); }
  #reformate-htpem .rh-tab { margin-top: 14px; font-family: var(--code); font-size: 12px; width: 100%; }
  #reformate-htpem .rh-tab th, #reformate-htpem .rh-tab td { text-align: left; padding: 4px 8px; }
  #reformate-htpem .rh-charts { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 20px; }
  #reformate-htpem figure { margin: 0; background: var(--panel, transparent); border: 1px solid var(--light-gray); border-radius: 8px; padding: 10px; }
  #reformate-htpem canvas { width: 100%; height: 270px; display: block; }
  #reformate-htpem figcaption { font-family: var(--code); font-size: 11px; color: var(--gray); margin-top: 6px; text-align: left; }
  #reformate-htpem .rh-status { font-family: var(--code); font-size: 12px; color: var(--gray); min-height: 1em; text-align: left; }
  table th, table td { text-align: left; vertical-align: top; }
  @media (max-width: 900px) {
    #reformate-htpem .rh-grid, #reformate-htpem .rh-charts { grid-template-columns: 1fr; }
    #reformate-htpem .rh-cards { grid-template-columns: 1fr 1fr; }
  }
</style>

<div id="reformate-htpem"></div>
<script type="module" src="{{ '/assets/3d/reformate-htpem.js' | relative_url }}"></script>

Move the sliders to change the reformer and the cell. Choose whether the cell's heat evaporates the feed or is kept for hot water. Tick the clean-up box to cut the CO before the anode and see what a preferential-oxidation stage would gain.
The curves take a second or two to update, because each point solves the full along-the-channel cell model.

## What the model shows

- At 160 °C and 0.2 A/cm² the default reformate (about 0.6 % CO) costs about 45 mV in all: roughly 29 mV from dilution and hydrogen depletion along the channel, and 17 mV from CO.
- CO coverage rises along the channel. The outlet, where hydrogen is scarce and the CO/H₂ ratio is highest, is the most poisoned part of the cell.
- The CO penalty falls with cell temperature: for the same reformate at 0.2 A/cm² it is about 31 mV at 140 °C, 17 mV at 160 °C and 10 mV at 180 °C, because less CO stays on the platinum.
- The CO penalty grows almost in proportion to current. At 0.4 A/cm² and 160 °C it is about 31 mV, nearly twice the value at 0.2 A/cm².
- A hotter reformer converts more methanol but makes more CO. At the default settings the electrical efficiency rises from 21 % at 240 °C to 39 % at 280 °C and peaks at about 41 % near 310 °C, where the reformate holds 1.4 % CO. Copper catalysts sinter faster at such temperatures, so running at the peak would cost catalyst life.
- Above the boiling point at the reformer pressure, the cell's own coolant can evaporate the methanol–water feed, and the anode off-gas alone usually heats the reformer, with heat to spare. A burner surplus means $\lambda_\mathrm{H_2}$ could come down and the efficiency go up.
- Where the cell's heat should go depends on $\lambda_\mathrm{H_2}$. At the default 1.25 the off-gas can also evaporate the feed, so the cell heat available for hot water rises from about 850 to 1400 W with no loss of electricity. At 1.10 the burner then needs 9 % extra methanol, and the electrical efficiency falls from 44 % to 40 %.

## The model

**Reformer.** The reformer is an isothermal plug-flow bed of Cu/ZnO/Al₂O₃ catalyst. Three reversible reactions run in parallel: steam reforming, the water–gas shift and methanol decomposition. Their rates are the Langmuir–Hinshelwood expressions of Peppley et al. [5], with the parameters of their Table 2, and the overall equilibrium constants of Gurau et al. [6]. The catalyst mass, 0.12 kg, is set so that 90 % of the methanol is converted at 280 °C, 3 bar, $S$ = 1.3 and 20 mL/min.
The menu also offers the simple model of the [methanol-reforming demonstrator]({{ '/methanol-reforming/' | relative_url }}), in which a single rate sets the conversion $X$ and the reverse water–gas shift goes part of the way to its equilibrium (Moe correlation [3]).
The wet outlet gas goes to the anode as it is, steam and unconverted methanol included. The optional clean-up stage cuts the CO to a set level and books the CO removed as CO₂.

**Anode channel.** The hydrogen feed is set by $\lambda_\mathrm{H_2}$ on the hydrogen in the reformate. Along the channel, hydrogen is consumed while CO, CO₂, steam and methanol pass through. The hydrogen partial pressure therefore falls towards the outlet, and the CO/H₂ ratio rises.

**CO coverage.** Dhar, Christner and Kush [1] measured CO poisoning of a porous Pt anode in 100 wt% H₃PO₄ and found the CO coverage linear in $\ln([\mathrm{CO}]/[\mathrm{H_2}])$, a Temkin isotherm, falling with temperature: $\theta_\mathrm{CO} = 0.90,\ 0.77,\ 0.66,\ 0.57$ plus $0.083$–$0.091\,\ln([\mathrm{CO}]/[\mathrm{H_2}])$ at 130, 150, 170 and 190 °C.
They condensed the four isotherms into one expression for 130–190 °C, which Nalbant et al. [4] also used. The model evaluates it with $T$ in kelvin at the local anode catalyst temperature and gas composition, limited to 0–0.99:

$$
\theta_\mathrm{CO} = 19.9\,\exp\!\left(-7.69\times10^{-3}\,T\right) + 0.085\,\ln\frac{x_\mathrm{CO}}{x_\mathrm{H_2}}
$$

The isotherms were measured for CO/H₂ ratios of roughly 1–8 %. Below about 1 % the expression is an extrapolation.

**Anode kinetics.** Hydrogen oxidation by the Tafel–Volmer route needs two free neighbouring Pt sites and is first order in hydrogen. In the linear part of the polarisation curve, Dhar et al. [1] took the ratio of the currents with and without CO as $(1-\theta_\mathrm{CO})^2$. The electrode resistance then rises by the inverse of that factor, so the CO loss is proportional to current. The model adds this resistance to the Butler–Volmer term of the CO-free surface:

$$
\eta_a = \frac{RT}{F}\,\mathrm{asinh}\frac{i}{2\,i_{0,a}} + i\,R_\mathrm{CO}\left[\frac{1}{(1-\theta_\mathrm{CO})^2}-1\right],
\qquad
i_{0,a} = i_{0,a}^\mathrm{ref}\,\frac{p_\mathrm{H_2}}{p}
$$

The lower $p_\mathrm{H_2}$ also enters the Nernst potential. Everything else (cathode kinetics, oxygen transport through the acid film, membrane, heat generation and conduction) is the cell model of the fuel-cell page, unchanged.
With a pure-hydrogen feed the model gives exactly the polarisation curve of that page.

**Size of the CO loss.** The only fitted constant is $R_\mathrm{CO}$ = 0.059 Ω cm². It comes from the difference between two measured curves of a Celtec-P1100 cell at 160 °C, one with 50 % CO₂ and one with 49 % CO₂ and 1 % CO in hydrogen (Huang et al. [8], read from their graph over 0.1–0.6 A/cm²):

| Current density | Measured CO loss [8] | This model |
|---|---|---|
| 0.1 A/cm² | 12 mV | 12 mV |
| 0.2 A/cm² | 22 mV | 23 mV |
| 0.3 A/cm² | 36 mV | 34 mV |
| 0.4 A/cm² | 41 mV | 45 mV |
| 0.5 A/cm² | 53 mV | 55 mV |
| 0.6 A/cm² | 69 mV | 65 mV |
| 0.8 A/cm² (not used in the fit) | 110 mV | 82 mV |

**Check against two other sources.** The constant was not changed for these comparisons. Dhar et al. [1] give fitted equations for their half cell and limit them to losses of 30 mV, so only values below that are used. Bujlo et al. [9] measured a 1 kW, 48-cell stack.

| Source and conditions | Measured CO loss | This model |
|---|---|---|
| Half cell, 130 °C, CO/H₂ 1.3 %, 0.1 A/cm² [1] | 21 mV | 20 mV |
| Half cell, 150 °C, CO/H₂ 1.3 %, 0.2 A/cm² [1] | 16 mV | 20 mV |
| Half cell, 170 °C, CO/H₂ 3.3 %, 0.2 A/cm² [1] | 13 mV | 17 mV |
| Half cell, 190 °C, CO/H₂ 8.7 %, 0.2 A/cm² [1] | 9 mV | 16 mV |
| Stack, 160 °C, 0.5 % CO, 0.21 A/cm² [9] | 35 mV | 13 mV |
| Stack, 160 °C, 1 % CO, 0.21 A/cm² [9] | 41 mV | 19 mV |
| Stack, 140 °C, 0.5 % CO, 0.21 A/cm² [9] | 49 mV | 25 mV |
| Stack, 140 °C, 1 % CO, 0.10 A/cm² [9] | 88 mV | 17 mV |

The model overstates the loss of the half cell, most of all at 190 °C. It gives about half of the loss of the stack or less, and at 140 °C with 1 % CO only a fifth. Published CO losses thus differ by about a factor of three at 160 °C, and the curves above should be read with that spread in mind. Above 30 mV, Dhar's losses at 150 °C and below rise faster than in proportion to current, as do those of Huang et al. above 0.6 A/cm². The model leaves this out, so it understates large losses.

**Heat balance.** The balance is per mole of liquid methanol at 25 °C, on a lower-heating-value basis:

| Duty | Value | Supplied by |
|---|---|---|
| Evaporate the premix | 37.6 + 44.0 S kJ/mol, plus sensible heat to 10 K below the cell | Cell coolant, if the cell runs at least 10 K above the boiling point at the reformer pressure and as far as its heat goes; the burner covers the rest, or all of it if the cell heat is kept for hot water |
| Superheat to the bed and react | 49.5 X kJ/mol for reforming, 41.2 kJ/mol per mole of CO from the shift | Burner fed with the anode off-gas: unused H₂, CO and methanol slip |
| Burner shortfall | Covered by burning extra methanol | Charged to the system efficiency |

The system efficiency is the cell's electrical output divided by the lower heating value of all the methanol used. The figure for electricity plus heat adds the cell and burner heat left over. It is an upper limit: it counts no heat losses beyond the burner/heat-exchanger efficiency, no pumps or fans, and no temperature differences in the heat exchangers. The power the reformer can support follows from the liquid feed rate, taking volumes of methanol and water as additive.

## Checks against published data

**Reformer kinetics.** Peppley et al. [5] measured the conversion at 1 bar with equal amounts of methanol and steam. The paper does not give the active surface of the catalyst. One value, 4.4 × 10⁴ m²/kg, brings all eight points of their Fig. 8 within about 3 % at both temperatures (points read from the graph):

| Bed temperature | Catalyst mass / methanol feed (kg s/mol) | Measured conversion | This model |
|---|---|---|---|
| 240 °C | 3.2 | 12.5 % | 12.7 % |
| 240 °C | 6.35 | 21 % | 21.1 % |
| 260 °C | 0.38 | 4.6 % | 4.7 % |
| 260 °C | 1.33 | 13 % | 12.9 % |
| 260 °C | 5.35 | 34 % | 34.3 % |

The agreement does not extend to high pressure: at 39 bar the model gives about 72 % where their graph shows 85 %. The kinetics were fitted at 160–260 °C, so the default 280 °C is a modest extrapolation.
The simple model agrees at the reference point, where both give 0.6 % CO, but its CO changes too fast with temperature: 2.4 % at 300 °C against 1.1 % with the measured kinetics.

**A published heat-and-power system.** Romero-Pascual and Soler [7] simulated a 1 kW methanol system with the reformer at equilibrium at 300 °C, $S$ = 2 and 90 % hydrogen utilisation. The equilibrium constants used here give their CO levels, for example 13,250 against 13,200 ppm. For a cell at 150 °C they report 23.7 % electrical efficiency and 87.5 % with hot water at 60 °C. Their electrical figure is the 1 kW divided by the heating value of all the methanol, so it leaves out pumps and fans too. The heat balance of this page, run at their operating point and with their cell voltage of 0.454 V, gives:

| Who evaporates the feed | Methanol burnt per mole reformed | Electrical efficiency |
|---|---|---|
| Romero-Pascual and Soler [7]: burner | 0.53 | 23.7 % |
| This model: burner | 0.24 | 29 % |
| This model: cell coolant | 0 | 36 % |

The gap between the first two rows is heat that this model leaves out, such as the preheating of the burner air and the heat lost with the exhaust. The last two rows show what the cell's waste heat is worth as steam rather than hot water.
Their empirical cell model also gives a higher voltage than ours when hot: about the same at 150 °C and 0.2 A/cm², but some 70 mV more at 180 °C. The long tests of Oono et al. on the [fuel-cell page]({{ '/fuelcell/' | relative_url }}) support a gain closer to ours, about 10 mV per 10 K. A design study should be calibrated on the actual membrane-electrode assembly.

## Limits of the model

| Limit | Effect |
|---|---|
| $\theta_\mathrm{CO}$ is an equilibrium isotherm | No CO electro-oxidation at the anode, no transient CO build-up after a load step, no air bleed. These matter at high current density and in load changes. The reformer side of a load change is on the [load-step page]({{ '/reformer-transient/' | relative_url }}). Bergmann et al. [2] model them dynamically. |
| Methanol slip treated as an inert diluent | In practice methanol and its oxidation intermediates also adsorb on Pt, and methanol in the anode can harm the membrane-electrode assembly over time. |
| Isotherm from half-cell data | Measured in 100 % H₃PO₄ on older Pt anodes at CO/H₂ of about 1–8 %. Below that it is extrapolated. Outside 130–190 °C the isotherm is extrapolated. |
| CO loss fitted to one cell | $R_\mathrm{CO}$ comes from one cell with 1 % CO at 160 °C and a hydrogen stoichiometry of 1.35. At 160 °C a stack lost 2.4 times as much [9], and at 140 °C the gap can be wider. A higher CO content, or a stoichiometry near 1.1, is an extrapolation. |
| Isothermal bed, one catalyst | A real bed is cooler near the inlet, where most of the heat is taken up. The kinetics belong to one commercial catalyst (BASF K3-110) without ageing, and to pressures near 1–3 bar. |
| Heat exchangers ideal apart from one efficiency | No pinch analysis, no heat losses from the reformer and stack beyond the burner/heat-exchanger efficiency. |

## References

1. H. P. Dhar, L. G. Christner and A. K. Kush, "Nature of CO adsorption during H₂ oxidation in relation to modeling for CO poisoning of a fuel cell anode", *J. Electrochem. Soc.* 134 (1987) 3021–3026.
2. A. Bergmann, D. Gerteisen and T. Kurz, "Modeling of CO poisoning and its dynamics in HTPEM fuel cells", *Fuel Cells* 10 (2010) 278–287.
3. J. M. Moe, "Design of water-gas shift reactors", *Chem. Eng. Prog.* 58 (1962) 33.
4. Y. Nalbant, C. O. Colpan and Y. Devrim, "Development of a one-dimensional and semi-empirical model for a high temperature proton exchange membrane fuel cell", *Int. J. Hydrogen Energy* 43 (2018) 5939–5950, Eq. (35).
5. B. A. Peppley, J. C. Amphlett, L. M. Kearns and R. F. Mann, "Methanol–steam reforming on Cu/ZnO/Al₂O₃ catalysts. Part 2. A comprehensive kinetic model", *Appl. Catal. A* 179 (1999) 31–49.
6. V. Gurau, A. Ogunleke and F. Strickland, "Design of a methanol reformer for on-board production of hydrogen as fuel for a 3 kW high-temperature proton exchange membrane fuel cell power system", *Int. J. Hydrogen Energy* 45 (2020) 31745–31759, Table 1.
7. E. Romero-Pascual and J. Soler, "Modelling of an HTPEM-based micro-combined heat and power fuel cell system with methanol", *Int. J. Hydrogen Energy* 39 (2014) 4053–4059.
8. C. Huang, Z. Wu and J. Zheng, "Effects of concentrated CO₂ on the performance of a PBI/H₃PO₄ high temperature proton exchange membrane fuel cell", *J. Power Sources* 614 (2024) 235053.
9. P. Bujlo, S. Pasupathi, Ø. Ulleberg, J. Scholta, M. V. Nomnqa, A. Rabiu and B. G. Pollet, "Validation of an externally oil-cooled 1 kWel HT-PEMFC stack operating at various experimental conditions", *Int. J. Hydrogen Energy* 38 (2013) 9847–9855.

{%
  include button.html
  link="research"
  text="Our research on hydrogen storage and integrated energy systems"
  icon="fa-solid fa-arrow-right"
  flip=true
  style="bare"
%}
