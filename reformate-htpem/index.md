---
title: Methanol reformate in an HT-PEM fuel cell
description: Interactive model of a methanol steam reformer feeding a high-temperature PEM fuel cell, with CO poisoning of the anode, hydrogen dilution along the channel and the heat balance of the reformer, cell and burner.
---

# {% include icon.html icon="fa-solid fa-cube" %}Methanol reformate in an HT-PEM fuel cell

A methanol steam reformer makes a wet gas of roughly two-thirds hydrogen and one-fifth CO₂, with some steam, a little unconverted methanol and up to a few per cent CO.
A fuel cell with a phosphoric-acid-doped PBI membrane at 140–200 °C can take this gas directly, without the shift and preferential-oxidation stages a Nafion cell needs, because CO binds much more weakly to platinum when it is hot.
This page couples the reformer model of the [methanol-reforming demonstrator]({{ '/methanol-reforming/' | relative_url }}) to the calibrated cell model of the [HT-PEM fuel cell page]({{ '/fuelcell/' | relative_url }}). It asks how much voltage the reformate costs, how that depends on cell temperature and CO, and whether the cell's waste heat and the anode off-gas can run the reformer.

<style>
  #reformate-htpem { margin: 26px 0 10px; }
  #reformate-htpem:empty::before { content: "Loading the reformer and cell model…"; color: var(--gray); font-family: var(--code); font-size: 12px; }
  #reformate-htpem .rh-ctl [hidden] { display: none; }
  #reformate-htpem .rh-grid { display: grid; grid-template-columns: 290px 1fr; gap: 22px; text-align: left; }
  #reformate-htpem .rh-ctl { display: grid; gap: 6px; align-content: start; font-family: var(--code); font-size: 12px; color: var(--gray); }
  #reformate-htpem .rh-ctl label { display: grid; }
  #reformate-htpem .rh-ctl output { float: right; color: var(--text); }
  #reformate-htpem .rh-ctl input[type="range"] { width: 100%; accent-color: var(--primary); }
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

Move the sliders to change the reformer and the cell. Tick the clean-up box to cut the CO before the anode and see what a preferential-oxidation stage would gain.
The curves take a second or two to update, because each point solves the full along-the-channel cell model.

## What the model shows

- At 160 °C and 0.2 A/cm² the default reformate (about 0.6 % CO) costs about 50 mV in all: roughly 30 mV from dilution and hydrogen depletion along the channel, and 20 mV from CO.
- CO coverage rises along the channel. The outlet, where hydrogen is scarce and the CO/H₂ ratio is highest, is the most poisoned part of the cell.
- The CO penalty falls steeply with cell temperature: for the same reformate it is about 50 mV at 140 °C, 20 mV at 160 °C and under 10 mV at 180 °C. This steep fall follows Dhar's measurements, to which the temperature dependence of the anode kinetics is fitted (see below).
- A hotter reformer converts more methanol but makes more CO. Above the boiling point at the reformer pressure, the cell's own coolant can evaporate the methanol–water feed, and the anode off-gas alone usually heats the reformer, with heat to spare. A burner surplus means $\lambda_\mathrm{H_2}$ could come down and the efficiency go up.

## The model

**Reformer.** The reformer is the model of the methanol-reforming page. Steam reforming converts a fraction $X$ of the methanol, and the reverse water–gas shift makes CO, proceeding part of the way to its equilibrium (Moe correlation [5]).
The wet outlet gas goes to the anode as it is, steam and unconverted methanol included. The optional clean-up stage cuts the CO to a set level and books the CO removed as CO₂.

**Anode channel.** The hydrogen feed is set by $\lambda_\mathrm{H_2}$ on the hydrogen in the reformate. Along the channel, hydrogen is consumed while CO, CO₂, steam and methanol pass through. The hydrogen partial pressure therefore falls towards the outlet, and the CO/H₂ ratio rises.

**CO coverage.** Dhar, Christner and Kush [1] measured CO poisoning of a porous Pt anode in 100 wt% H₃PO₄ and found the CO coverage linear in $\ln([\mathrm{CO}]/[\mathrm{H_2}])$, a Temkin isotherm, falling with temperature: $\theta_\mathrm{CO} = 0.90,\ 0.77,\ 0.66,\ 0.57$ plus $0.083$–$0.091\,\ln([\mathrm{CO}]/[\mathrm{H_2}])$ at 130, 150, 170 and 190 °C.
Nalbant et al. [6] condensed these isotherms, after Dhar et al. [2], into one expression for 130–190 °C, which reproduces the four intercepts to within 0.01. The model uses it with $T$ in kelvin, evaluated at the local anode catalyst temperature and gas composition and limited to 0–0.99:

$$
\theta_\mathrm{CO} = 19.9\,\exp\!\left(-7.69\times10^{-3}\,T\right) + 0.085\,\ln\frac{x_\mathrm{CO}}{x_\mathrm{H_2}}
$$

The isotherms were measured for CO/H₂ ratios of roughly 1–8 %. Below about 1 % the expression is an extrapolation.

**Anode kinetics.** Hydrogen oxidation by the Tafel–Volmer route needs two free neighbouring Pt sites and is first order in hydrogen. Dhar et al. [1] also found that the apparent activation energy of hydrogen oxidation rises with CO, from 1.8 kcal/mol in pure hydrogen to 10.6 kcal/mol at a CO/H₂ ratio of 8.7 %, where $\theta_\mathrm{CO} \approx 0.5$: about 74 kJ/mol per unit coverage. Both effects enter the anode exchange current density:

$$
i_{0,a} = i_{0,a}^\mathrm{ref}\,(1-\theta_\mathrm{CO})^2\,\frac{p_\mathrm{H_2}}{p}\,
\exp\!\left[-\frac{\theta_\mathrm{CO}\,E_\mathrm{CO}}{R}\left(\frac{1}{T}-\frac{1}{T_\mathrm{CO}}\right)\right],
\qquad
\eta_a = \frac{RT}{F}\,\mathrm{asinh}\frac{i}{2\,i_{0,a}}
$$

The lower $p_\mathrm{H_2}$ also enters the Nernst potential. Everything else (cathode kinetics, oxygen transport through the acid film, membrane, heat generation and conduction) is the cell model of the fuel-cell page, unchanged.
With a pure-hydrogen feed the model gives exactly the polarisation curve of that page.

**Fit to Dhar's poisoning losses.** Dhar et al. [1] fitted the anode voltage lost to CO in their half cell as linear in $\ln([\mathrm{CO}]/[\mathrm{H_2}])$ at 130, 150, 170 and 190 °C. $E_\mathrm{CO}$ and $T_\mathrm{CO}$ were fitted to those losses at 0.2 A/cm² and CO/H₂ of 1.3–8 %, with the full cell model run with a large hydrogen excess so that the CO/H₂ ratio stays nearly uniform along the channel, as in a half cell.
The fit gives $E_\mathrm{CO}$ = 74 kJ/mol, the same as Dhar's Arrhenius plots imply, and $T_\mathrm{CO}$ = 427 K (154 °C). It cuts the root-mean-square error from 15 mV with site blocking alone to 6 mV.

| Cell temperature | CO/H₂ | Dhar et al. [1], half cell | Site blocking only | This model |
|---|---|---|---|---|
| 130 °C | 1.3 % | 42 mV | 37 mV | 57 mV |
| 130 °C | 5 % | 86 mV | 55 mV | 79 mV |
| 150 °C | 1.3 % | 16 mV | 24 mV | 25 mV |
| 150 °C | 5 % | 37 mV | 37 mV | 39 mV |
| 170 °C | 1.3 % | 7 mV | 16 mV | 9 mV |
| 170 °C | 5 % | 16 mV | 26 mV | 16 mV |
| 190 °C | 1.3 % | 4 mV | 10 mV | 2 mV |
| 190 °C | 5 % | 7 mV | 18 mV | 4 mV |

The temperature trend now matches. What remains is a weaker dependence on the CO level than measured: at 130–150 °C the model overstates the loss at low CO and understates it at high CO. Dhar's losses rise linearly with current density, whereas the Butler–Volmer anode of the model rises more slowly once it is heavily poisoned. Dhar's electrode was a phosphoric-acid fuel cell anode, not an HT-PEM MEA, so the fit transfers the temperature behaviour, not the absolute anode activity. Outside 130–190 °C both the isotherm and the fit are extrapolated.

**Heat balance.** The balance is per mole of liquid methanol at 25 °C, on a lower-heating-value basis:

| Duty | Value | Supplied by |
|---|---|---|
| Evaporate the premix | 37.6 + 44.0 S kJ/mol, plus sensible heat to 10 K below the cell | Cell coolant, if the cell runs above the boiling point at the reformer pressure; otherwise the burner |
| Superheat to the bed and react | 49.5 X kJ/mol for reforming, 41.2 kJ/mol per mole of CO from the shift | Burner fed with the anode off-gas: unused H₂, CO and methanol slip |
| Burner shortfall | Covered by burning extra methanol | Charged to the system efficiency |

The system efficiency is the cell's electrical output divided by the lower heating value of all the methanol used. The power the reformer can support follows from the liquid feed rate, taking volumes of methanol and water as additive.

## Limits of the model

| Limit | Effect |
|---|---|
| $\theta_\mathrm{CO}$ is an equilibrium isotherm | No CO electro-oxidation at the anode, no transient CO build-up after a load step, no air bleed. These matter at high current density and in load changes. Bergmann et al. [4] model them dynamically. |
| Methanol slip treated as an inert diluent | In practice methanol and its oxidation intermediates also adsorb on Pt, and methanol in the anode can harm the membrane-electrode assembly over time. |
| Isotherm from half-cell data | Measured in 100 % H₃PO₄ on older Pt anodes at CO/H₂ of about 1–8 %. Below that it is extrapolated. Modern alloy catalysts are more tolerant, so the CO penalty here is on the pessimistic side. Outside 130–190 °C the isotherm and the activation-energy fit are extrapolated. |
| Anode exchange current density not fitted to reformate data | The CO penalty scales with it. Its temperature dependence under CO is fitted to Dhar's half-cell data, but its absolute value is not; calibration against measured HT-PEM reformate polarisation curves, such as those of Korsgaard et al. [3], is the next step. |
| Heat exchangers ideal apart from one efficiency | No pinch analysis, no heat losses from the reformer and stack beyond the burner/heat-exchanger efficiency. |

## References

1. H. P. Dhar, L. G. Christner and A. K. Kush, "Nature of CO adsorption during H₂ oxidation in relation to modeling for CO poisoning of a fuel cell anode", *J. Electrochem. Soc.* 134 (1987) 3021–3026.
2. H. P. Dhar, A. K. Kush, D. N. Patel and L. G. Christner, "Modeling for CO poisoning of a fuel cell anode", in *Electrochemical and Thermal Modeling of Battery, Fuel Cell and Photoenergy Conversion Systems*, The Electrochemical Society (1986) 284–297.
3. A. R. Korsgaard, R. Refshauge, M. P. Nielsen, M. Bang and S. K. Kær, "Experimental characterization and modeling of commercial polybenzimidazole-based MEA performance", *J. Power Sources* 162 (2006) 239–245.
4. A. Bergmann, D. Gerteisen and T. Kurz, "Modeling of CO poisoning and its dynamics in HTPEM fuel cells", *Fuel Cells* 10 (2010) 278–287.
5. J. M. Moe, "Design of water-gas shift reactors", *Chem. Eng. Prog.* 58 (1962) 33.
6. Y. Nalbant, C. O. Colpan and Y. Devrim, "Development of a one-dimensional and semi-empirical model for a high temperature proton exchange membrane fuel cell", *Int. J. Hydrogen Energy* 43 (2018) 5939–5950, Eq. (35).

{%
  include button.html
  link="research"
  text="Our research on hydrogen storage and integrated energy systems"
  icon="fa-solid fa-arrow-right"
  flip=true
  style="bare"
%}
