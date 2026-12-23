---
title: HT-PEM fuel cell
description: Interactive 3D model of a high-temperature PEM fuel cell, showing reactant and proton transport and phosphoric acid migration.
---

# {% include icon.html icon="fa-solid fa-cube" %}HT-PEM fuel cell

High-temperature polymer electrolyte membrane fuel cells (HT-PEMFCs) run at around 160 °C, using a polybenzimidazole (PBI) membrane doped with phosphoric acid as the proton conductor.
At this temperature the product water leaves as vapour, the catalyst tolerates far more carbon monoxide than in low-temperature cells, and the waste heat is easier to reject or reuse, which matters for fuel-cell propulsion in aircraft.
Drag to orbit the model, move the current-density slider to change the load, and switch on the acid view to see how phosphoric acid redistributes.

<style>
  #fuelcell-3d { position: relative; margin: 28px 0 8px; border: 1px solid var(--light-gray); border-radius: 10px; background: color-mix(in srgb, var(--background-alt) 55%, transparent); overflow: hidden; }
  #fuelcell-3d .fc-stage { position: relative; width: 100%; aspect-ratio: 16 / 10; max-height: 78vh; min-height: 320px; touch-action: none; }
  #fuelcell-3d .fc-stage canvas { display: block; width: 100%; height: 100%; cursor: grab; }
  #fuelcell-3d .fc-stage canvas:active { cursor: grabbing; }
  #fuelcell-3d .fc-labels { position: absolute; inset: 0; pointer-events: none; }
  #fuelcell-3d .fc-label { font-family: var(--code); font-size: 11px; letter-spacing: 1px; text-transform: uppercase; color: var(--text); background: var(--panel); border: 1px solid var(--light-gray); border-radius: 4px; padding: 3px 7px; white-space: nowrap; }
  #fuelcell-3d .fc-label.fc-anode { border-color: #c9d6dc; }
  #fuelcell-3d .fc-label.fc-cathode { border-color: #9fbb9b; }
  #fuelcell-3d .fc-label.fc-muted { color: var(--gray); }
  #fuelcell-3d .fc-ui { display: flex; flex-wrap: wrap; gap: 10px 14px; align-items: center; padding: 12px 14px; border-top: 1px solid var(--light-gray); background: var(--panel); }
  #fuelcell-3d .fc-group { display: inline-flex; border: 1px solid var(--light-gray); border-radius: 6px; overflow: hidden; }
  #fuelcell-3d .fc-group button { font-family: var(--code); font-size: 12px; letter-spacing: 0.5px; color: var(--gray); background: transparent; border: 0; border-right: 1px solid var(--light-gray); padding: 7px 11px; cursor: pointer; }
  #fuelcell-3d .fc-group button:last-child { border-right: 0; }
  #fuelcell-3d .fc-group button:hover { color: var(--text); }
  #fuelcell-3d .fc-group button[aria-pressed="true"] { color: var(--text); background: color-mix(in srgb, var(--primary) 22%, transparent); }
  #fuelcell-3d .fc-readout { display: flex; flex-wrap: wrap; gap: 6px 16px; align-items: center; margin-left: auto; font-family: var(--code); font-size: 12px; color: var(--text); }
  #fuelcell-3d .fc-readout .fc-note { color: var(--gray); font-size: 11px; }
  #fuelcell-3d .fc-bar { display: none; align-items: center; gap: 6px; color: var(--gray); font-size: 11px; }
  #fuelcell-3d .fc-bar i { order: 2; display: block; width: 110px; height: 8px; border-radius: 4px; }
  #fuelcell-3d .fc-bar em { font-style: normal; }
  #fuelcell-3d .fc-bar em:last-child { order: 3; }
  #fuelcell-3d.fc-acid .fc-bar { display: inline-flex; }
  #fuelcell-3d:not(.fc-ready) { min-height: 360px; display: grid; place-items: center; color: var(--gray); font-family: var(--code); font-size: 12px; }
  #fuelcell-3d.fc-fallback { padding: 24px; }
  @media (max-width: 700px) {
    #fuelcell-3d .fc-stage { aspect-ratio: 4 / 5; }
    #fuelcell-3d .fc-label { font-size: 9px; padding: 2px 5px; }
    #fuelcell-3d .fc-readout { margin-left: 0; }
  }
  #fuelcell-3d .fc-load { display: inline-flex; align-items: center; gap: 8px; font-family: var(--code); font-size: 12px; color: var(--gray); }
  #fuelcell-3d .fc-load input { width: 150px; accent-color: var(--primary); }
  #fuelcell-3d .fc-load b { color: var(--text); font-weight: 500; min-width: 92px; }
  #fuelcell-3d .fc-legend { display: inline-flex; flex-wrap: wrap; gap: 4px 10px; align-items: center; color: var(--gray); font-size: 11px; }
  #fuelcell-3d .fc-legend i { display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: var(--c); margin-right: 4px; vertical-align: -1px; }
  #fuelcell-3d .fc-bar i { order: 0; }
  #fuelcell-3d .fc-bar em:last-child { order: 0; }
</style>

<div id="fuelcell-3d">Loading 3D model…</div>

<script type="module" src="{{ '/assets/3d/fuelcell.js' | relative_url }}"></script>

{% include section.html %}

## What the model shows

- **Section view.** The cell is cut open through one flow channel on each side, so the whole membrane electrode assembly is visible: bipolar plates with flow channels, gas diffusion layers, platinum-on-carbon catalyst layers and the acid-doped PBI membrane in the middle. Layer thicknesses are exaggerated for clarity.
- **Anode.** Hydrogen flows down the anode channel, diffuses through the gas diffusion layer and is split at the catalyst layer into protons and electrons.
- **Membrane.** Protons cross the membrane through the phosphoric acid, while electrons travel round the external circuit and power the load.
- **Cathode.** Oxygen from the air diffuses to the cathode catalyst layer, where it combines with protons and electrons to form water, which leaves as vapour with the cathode stream.
- **Load.** Raising the current density consumes more of the reactants and speeds up the transport, while the cell voltage falls along the polarisation curve.
- **Phosphoric acid migration.** The acid is not bound to the polymer, so under load it can move from the cathode towards the anode. Operando X-ray imaging has shown this migration becomes much stronger at high current densities, roughly above 0.4 A cm⁻², and can flood the anode gas diffusion layer. The acid view shows this trend.

The voltage and power in the 3D view come from the calibrated cell model described below. The acid profile is still an illustrative trend, not a simulation result.

{% include section.html %}

## Cell model and equivalent thermal network

The numbers behind the 3D view come from a steady-state model of one HT-PEM cell, 50 cm² active area, running on hydrogen and air at ambient pressure.
It is small enough to solve in your browser in a few tens of milliseconds, so everything below is live: change the load, the coolant or the thermal properties and the network, the profiles and the polarisation curve update together.

- **Along the channel.** Co-flow hydrogen and air channels are split into segments. All segments share one cell voltage, so the local current density adjusts to the local oxygen partial pressure and temperature, and the gas compositions are marched from inlet to outlet.
- **Electrochemistry.** Nernst potential from the local temperature and partial pressures; Tafel oxygen reduction with Arrhenius kinetics (E<sub>a</sub> = 72.4 kJ mol⁻¹) and a small hydrogen crossover current; Butler–Volmer hydrogen oxidation; PBI/H₃PO₄ membrane conductivity with Arrhenius temperature dependence and a water-vapour term; oxygen transport through the gas diffusion layer (Bruggeman-corrected diffusion, with the sideways path from under the channels to under the ribs solved in two dimensions) and the acid film over the catalyst, whose O₂ permeability rises with temperature; proton transport through the cathode catalyst layer as a transmission line [8]; and the convective boundary layer between the channel gas and the GDL surface, with h<sub>m</sub> = Sh D / D<sub>h</sub> and Sh = 5.39 for laminar flow with uniform wall flux [7] (§6.5.2).
- **Calibration.** The cathode exchange current density, transfer coefficient and electronic resistance are fitted to a Celtec-P1000 MEA at 160 °C with H₂/air stoichiometry 1.2/2.0: 0.95 V at open circuit, 0.648 V at 0.2 A cm⁻² and 0.09 Ω cm² high-frequency resistance [1, 2]. The resulting Tafel slope is about 114 mV per decade. When the water-vapour and film-temperature terms below were added, three values were refitted: the dry membrane conductivity (0.091 S cm⁻¹, which keeps the 0.09 Ω cm² HFR), the cathode exchange current density (which keeps 0.648 V at 0.2 A cm⁻²) and the film resistance at 160 °C (130.5 s m⁻¹, which keeps the voltage at 1 A cm⁻² at 0.315 V). Between these points the curve moved by up to 7 mV.
- **Membrane conductivity and water vapour.** The conductivity of PBI/H₃PO₄ rises with the surrounding relative humidity, because the acid and water reach an equilibrium that sets the mobile proton carriers [16]. Ma et al. measured this over 100–200 °C, and Jiao & Li fitted it as a factor B = 1 + c(T)·RH on the Arrhenius conductivity, with c rising from about 2 at 140 °C to 8 at 180 °C [14]. Here RH is the cathode-channel water partial pressure over the saturation pressure at the membrane temperature. The air enters nearly dry and leaves with the product water, so at 0.4 A cm⁻² RH rises from 0.2 % to 2.8 % along the channel and the membrane resistance falls by 15 % from inlet to outlet. Li et al. found the conductivity of highly doped membranes insensitive to humidity [15], so the sensitivity table spans the term from zero to its full size.
- **Acid-film oxygen transport and temperature.** The film resistance is inversely proportional to the O₂ permeability of the acid, the product of diffusivity and solubility. In 98 % H₃PO₄ the diffusivity has an activation energy of 24.7 kJ mol⁻¹ (5.9 kcal mol⁻¹) [17], and near 96 wt% the solubility hardly depends on temperature [18]. The film resistance therefore falls by about 8 % for every 10 K, and the hot outlet region gets more oxygen than the inlet. In dilute acid the solubility falls as the temperature rises, and a review of HT-PEMFC models warns that the lower solubility could outweigh the faster diffusion [19] (§4.2.1). The sensitivity table includes that case (activation energy 0).
- **Voltage loss breakdown.** Following Cimenti and Stumper [13] (ch. 9), the gap between a reference Nernst voltage and the cell voltage is split into its parts. The reference uses the inlet gas at the local catalyst-layer temperature, and every loss is averaged over the segments with the local current as weight. The cathode overpotential is split exactly into five parts: ORR kinetics at the inlet O₂, the extra current that burns crossover H₂, O₂ used up along the channel, the drop through the gas path (channel, GDL and under the ribs; the pressure-dependent R<sub>P</sub>), and the drop through the acid film (R<sub>NP</sub>). The down-the-channel Nernst terms of [13] (§9.10) are shown separately for O₂ and for product water. The parts add up to the cell voltage to within a microvolt.
  At 0.4 A cm⁻² ORR kinetics take 494 mV of the 656 mV total. The other main parts are the Nernst water term (41 mV, large because the inlet air is dry), HOR (28 mV), the membrane (24 mV), the acid film (22 mV) and O₂ depletion along the channel (18 mV). The gas path costs only 5 mV.
- **Cathode catalyst layer.** Protons reach the reaction sites through the acid in the pores, so the layer behaves as a transmission line: a proton resistance R<sub>p</sub> = L<sub>CL</sub>/σ<sub>CL</sub> spread across the thickness, with the charge-transfer resistance and double layer distributed along it [8]. For a uniform interfacial resistance the steady loss is η<sub>p</sub> = 2b ln(sinh ν / ν), with ν² = R<sub>p</sub> i / b and b the Tafel slope per e-fold. This tends to i R<sub>p</sub>/3 at low current and is the exact integral of the transmission line's DC resistance, so the steady model and the impedance below stay consistent. σ<sub>CL</sub> = 0.04 S cm⁻¹ at 160 °C (R<sub>p</sub> ≈ 0.05 Ω cm²) is an assumed value. It costs about 6 mV at 0.4 A cm⁻², and the cathode exchange current density was refitted to keep the calibration point.
- **Heat sources.** Each heat source is placed in the layer where it is released, following the energy source terms of [7] (Table 3.2):
  - **Cathode catalyst layer:** the reversible (entropic) heat, less any anode share; the oxygen reduction overpotential; the proton Joule heat inside the layer (η<sub>p</sub> i); and the burning of crossover hydrogen.
  - **Anode catalyst layer:** the hydrogen oxidation overpotential and the anode share of the reversible heat (the Peltier heat), T S<sub>a</sub> i / 2F.
  - **Membrane:** proton Joule heat.
  - **GDLs:** electronic Joule heat, using a through-plane conductivity of 1250 S m⁻¹.
  - **Plate/GDL contacts:** the remaining electronic resistance.

  Together the sources equal (E<sub>TH</sub> − V) i, the difference between the thermoneutral voltage (1.25 V) and the cell voltage, times the current density. The split of the reversible heat between the electrodes is uncertain. Calorimetry on a low-temperature cell put nearly all of it at the cathode [9], which is the default here (S<sub>a</sub> = 0). Seebeck measurements on a hydrogen electrode give S<sub>a</sub> ≈ 67 J mol⁻¹ K⁻¹ [10]. With the slider at that value the anode releases heat and the cathode absorbs some. Even so, the two catalyst layers change temperature by only about 0.1 K, because the membrane between them is thin. The table under the network lists every source at the hottest point.
- **Equivalent thermal network.** At every segment the cell is a one-dimensional resistance–capacitance (Cauer) ladder through its thickness: bipolar plate, gas diffusion layer, catalyst layer, membrane, catalyst layer, gas diffusion layer, bipolar plate, each split into finite volumes, with a contact resistance where the plates touch the GDL ribs and a convective film to the coolant on both faces.
  Heat leaves the catalyst layer over the whole area but enters the plate only through the ribs, so it has to spread sideways in the GDL. GDLs conduct heat several times better in-plane than through-plane [7] (§10.3.2); a ratio of 5 is assumed.
  A two-dimensional finite-volume solve over half a channel pitch (1.2 mm channels and lands) gives the extra spreading resistance that the one-dimensional ladder misses, and it is added in series with the rib contact.
  It is 2.9 K cm² W⁻¹ on each side at the default properties, and 8.4 K cm² W⁻¹ if the GDL were isotropic. The hottest catalyst layer runs 0.3 K warmer at 0.4 A cm⁻² and 0.9 K warmer at 1 A cm⁻² than without it.
  The 2-D grid (128 × 32 volumes) has a GCI of 0.3 %; the observed order is about 1.7 rather than 2 because the temperature gradient is singular at the rib edge. The coolant warms along the channel by an energy balance. Temperatures and electrochemistry are iterated until they agree.
- **Thermal impedance.** Solving the eigenproblem of the discretised network gives the exact Foster form of the transient thermal impedance of the cathode catalyst layer, Z<sub>th</sub>(t) = Σ R<sub>i</sub>(1 − e<sup>−t/τ<sub>i</sub></sup>): how fast the hottest layer heats up after a step in load, and which layers set each time scale.

<style>
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) { margin: 24px 0 8px; font-size: 15px; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age):empty::before { content: "Loading the cell model…"; color: var(--gray); font-family: var(--code); font-size: 12px; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-ui { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px 22px; align-items: center; padding: 14px 16px; border: 1px solid var(--light-gray); border-radius: 10px; background: var(--panel); }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-ctl { display: grid; grid-template-columns: 1fr; gap: 2px; font-family: var(--code); font-size: 12px; color: var(--gray); }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-ctl span { display: flex; justify-content: space-between; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-ctl input { width: 100%; accent-color: var(--primary); }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-ctl b { color: var(--text); font-weight: 500; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-btn { justify-self: start; font-family: var(--code); font-size: 12px; color: var(--text); background: transparent; border: 1px solid var(--light-gray); border-radius: 6px; padding: 6px 12px; cursor: pointer; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-readout { display: flex; flex-wrap: wrap; gap: 8px 24px; margin: 14px 2px; font-family: var(--code); }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-readout span { display: grid; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-readout em { font-style: normal; font-size: 11px; color: var(--gray); }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-readout b { font-size: 16px; font-weight: 500; color: var(--text); }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 16px; margin: 16px 0; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-card { border: 1px solid var(--light-gray); border-radius: 10px; padding: 12px 14px; background: color-mix(in srgb, var(--background-alt) 45%, transparent); min-width: 0; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-grid .fn-grid .fn-card { background: transparent; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-wide { margin: 16px 0; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-h { margin: 0 0 8px; font-size: 13px; font-family: var(--code); font-weight: 500; letter-spacing: 0.3px; color: var(--text); }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-cv { display: block; width: 100%; height: 280px; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-cv-s { height: 260px; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-svg { overflow-x: auto; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-svg svg { display: block; width: 100%; min-width: 640px; height: auto; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-table { overflow-x: auto; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) table { width: 100%; border-collapse: collapse; margin: 10px 0 4px; font-family: var(--code); font-size: 12px; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) th, :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) td { text-align: left; padding: 4px 8px; border-bottom: 1px solid var(--light-gray); }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) th { color: var(--gray); font-weight: 500; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) td small { color: var(--gray); }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) tr.fn-pick td { background: color-mix(in srgb, var(--primary) 18%, transparent); font-weight: 600; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-note { font-size: 13px; color: var(--gray); margin: 6px 0 0; }
  :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-sw { display: inline-block; width: 10px; height: 10px; margin-right: 6px; border-radius: 2px; vertical-align: -1px; opacity: 0.8; }
  :is(#fuelcell-faults, #fuelcell-flow, #fuelcell-age) .fn-seg { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 6px; }
  :is(#fuelcell-faults, #fuelcell-flow, #fuelcell-age) .fn-chip { font-family: var(--code); font-size: 12px; color: var(--gray); background: transparent; border: 1px solid var(--light-gray); border-radius: 14px; padding: 5px 11px; cursor: pointer; }
  :is(#fuelcell-faults, #fuelcell-flow, #fuelcell-age) .fn-chip:hover { color: var(--text); }
  :is(#fuelcell-faults, #fuelcell-flow, #fuelcell-age) .fn-chip[aria-pressed="true"] { color: var(--text); background: color-mix(in srgb, var(--primary) 22%, transparent); border-color: var(--primary); }
  #fuelcell-faults td.fn-mid { background: color-mix(in srgb, #d9a275 18%, transparent); }
  #fuelcell-faults td.fn-hi { background: color-mix(in srgb, #c0755f 30%, transparent); font-weight: 600; }
  #fuelcell-faults:empty::before { content: "Loading the fault study…"; color: var(--gray); font-family: var(--code); font-size: 12px; }
  @media (max-width: 700px) { :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-grid { grid-template-columns: 1fr; } :is(#fuelcell-network, #fuelcell-eis, #fuelcell-faults, #fuelcell-sens, #fuelcell-step, #fuelcell-rib, #fuelcell-flow, #fuelcell-temp, #fuelcell-age) .fn-cv { height: 240px; } }
</style>

<div id="fuelcell-network"></div>

<script type="module" src="{{ '/assets/3d/fuelcell-network.js' | relative_url }}"></script>

{% include section.html %}

## Grid independence

The model has two numerical grids: the number of segments along the channel and the number of finite volumes in each layer through the thickness.
Each was refined by a factor of two at a time with the other held fine, at 0.6 A cm⁻² where gradients are steep, and the grid convergence index (GCI) of Celik et al. [3] was computed for every triplet of grids.
Both grids converge at the expected second order (observed p ≈ 2).

| Segments along the channel | Cell voltage (V) | Mean cathode-CL T (°C) | Current non-uniformity σ/ī | GCI voltage | GCI mean T | GCI σ/ī |
|---|---|---|---|---|---|---|
| 5 | 0.50026 | 167.213 | 0.1761 | – | – | – |
| 10 | 0.50019 | 167.224 | 0.1813 | – | – | – |
| 20 | 0.50020 | 167.227 | 0.1830 | 0.001 % | 0.019 % | 0.613 % |
| **40** | **0.50021** | **167.228** | **0.1836** | **0.004 %** | **0.005 %** | **0.160 %** |
| 80 | 0.50022 | 167.228 | 0.1837 | 0.00041 % | 0.001 % | 0.038 % |
| 160 | 0.50022 | 167.228 | 0.1838 | 0.00009 % | 0.00031 % | 0.009 % |
| 320 | 0.50022 | 167.228 | 0.1838 | 0.00002 % | 0.00008 % | 0.002 % |

| Volumes per layer | Nodes through the cell | Mean cathode-CL rise (K) | Z<sub>th</sub>(0.1 s) (K cm² W⁻¹) | R<sub>th</sub> (K cm² W⁻¹) | GCI rise | GCI Z<sub>th</sub>(0.1 s) | GCI R<sub>th</sub> |
|---|---|---|---|---|---|---|---|
| 1 | 7 | 7.2763 | 3.2399 | 9.0950 | – | – | – |
| 2 | 14 | 7.2395 | 3.0865 | 9.0105 | – | – | – |
| 4 | 28 | 7.2303 | 3.0486 | 8.9894 | 0.053 % | 0.511 % | 0.098 % |
| **8** | **56** | **7.2279** | **3.0392** | **8.9841** | **0.013 %** | **0.129 %** | **0.025 %** |
| 16 | 112 | 7.2274 | 3.0368 | 8.9827 | 0.003 % | 0.032 % | 0.006 % |
| 32 | 224 | 7.2272 | 3.0362 | 8.9824 | 0.00083 % | 0.008 % | 0.002 % |
| 64 | 448 | 7.2272 | 3.0361 | 8.9823 | 0.00021 % | 0.002 % | 0.00038 % |

The current non-uniformity is the most demanding quantity along the channel and the short-time thermal impedance the most demanding through the thickness.
**The model uses 40 segments and 8 volumes per layer (56 nodes through the cell, 2,240 in total)**: the coarsest grid for which every monitored quantity has GCI below 0.2 %, at about 20 ms per solve.
Doubling either grid changes the cell voltage by less than 0.001 % and the catalyst-layer temperature rise by less than 0.02 %.

{% include section.html %}

## Property ranges and transport checks

The thermal properties in the model are typical literature values, not measurements on our cells, so it matters how far their plausible ranges move the answer.
The ranges below are taken from the property data in [7] (§10.3.2) where it gives them, and are marked as assumed otherwise.
Each property is set to the low and then the high end of its range with everything else held, and the change in the hottest catalyst-layer temperature and in the cell voltage is plotted for the current operating point.
At 0.4 A cm⁻²:
- **Temperature.** The through-plane conductivity of the GDL dominates. Our 0.5 W m⁻¹ K⁻¹ is the top of the 0.1–0.5 W m⁻¹ K⁻¹ range in [7]. At the bottom end the hottest catalyst layer runs about 6 K warmer, which more than doubles its rise above the coolant inlet.
  The plate/GDL contact resistance, the coolant heat-transfer coefficient and the in-plane anisotropy of the GDL follow, at a few tenths of a kelvin each. The plate conductivity hardly matters across 20–100 W m⁻¹ K⁻¹, because the plate is already a small part of the path.
- **Voltage.** The membrane conductivity and the catalyst-layer proton conductivity dominate, as expected, followed by the GDL conductivity through the temperature.
  The two terms added from the HT-PEM literature are smaller at this current. Without the water-vapour term the cell loses 2 mV. A film permeability that does not rise with temperature costs 2 mV here, but at 1 A cm⁻² it is decisive: the cell can no longer carry that current at all. At 35 kJ mol⁻¹ the voltage at 1 A cm⁻² rises by 40 mV. The temperature dependence of the film's oxygen solubility is therefore worth measuring before the model is used near the limiting current.

A measurement of the GDL through-plane conductivity under compression, at operating temperature, would therefore remove the largest thermal uncertainty in the model.
The second table follows the oxygen from the channel to the platinum. The channel boundary layer uses the Sherwood-number correlation of [7] (§6.5.2).

Oxygen enters the GDL only under the channels, but it is consumed over the whole active area, including under the ribs. It must therefore also diffuse sideways through the GDL.
This is the same problem as the heat spreading in the GDL with the roles of the faces swapped, so the same two-dimensional finite-volume solver is used.
The open face is now the channel, coupled through its boundary layer, and the ribs are impermeable. The in-plane diffusivity of the GDL is taken as 1.5 times the through-plane value; this is an assumption.
Following the split of the oxygen transport resistance in [13] (§9.8.6), the channel, GDL and sideways terms form the pressure-dependent part. The acid film over the platinum is the pressure-independent part.

The sideways path adds about 15 s m⁻¹, as much as the through-plane path of the GDL. The film remains the largest term, at about 77 % at 160 °C.
Under the middle of a rib the oxygen drop from the channel is about twice that under the middle of the channel. At the limiting current the rib centre still carries about 80 % of the local current of the channel centre, because the film resistance is the same everywhere and limits how far the reaction can shift towards the channel.
When the 2-D path was added, the film resistance was lowered so that the total oxygen resistance at the limiting current stayed the same. It was later refitted together with its temperature dependence (see Calibration above).
The split matters at high current: at 1 A cm⁻² the sideways path costs about 55 mV against the same film. Over an in-plane diffusivity ratio of 1–3, the voltage at 1 A cm⁻² moves by 61 mV.
The 2-D grid converges at about the expected order (GCI below 0.1 %). Separating the two parts experimentally needs limiting currents at several oxygen fractions and pressures, as in [13].

<div id="fuelcell-sens"></div>

{% include section.html %}

## Under the channel and under the rib

The cell model carries the rib effect as a resistance, which gives the right voltage but not where the current flows. This block resolves it. At three positions along the cell the current density is solved point by point across half a channel pitch, with the local oxygen, the local temperature and the reaction rate all coupled.

- **Method.** The two-dimensional GDL solver is run once for a unit flux through each column of the catalyst layer, for oxygen and for heat. Superposing these responses gives the oxygen and temperature under any current profile. The profile that puts every point at one cell voltage is then found by Newton iteration, with the mean current fixed by the cell model.
- **At moderate load the ribs barely matter.** At 0.4 A cm⁻² the rib centre carries 5 % less current than the channel centre, although the oxygen has further to go. With Tafel kinetics the current follows the oxygen at the platinum, and at this load more than half of the channel value still reaches it.
- **Near the limiting current they do.** The gap grows to 12 % at 0.8 A cm⁻² and 19 % at 1 A cm⁻². With the default geometry it cannot go much beyond 20 %, because the acid film has the same resistance everywhere.
- **Heat adds to the effect.** The catalyst layer under the channel is further from the cooled ribs and runs 0.4 K hotter at 0.4 A cm⁻², 1.7 K at 1 A cm⁻². The warmer side reacts faster, which accounts for about a tenth of the current gap.
- **Finer is better than wider.** At 0.8 A cm⁻² a 1.2 mm pitch closes the gap to 2 % and gains 11 mV; a 4 mm pitch opens it to 34 % and costs 19 mV. The pressure drop is weighed in the next block; the ohmic contact, which favours wider ribs, is not included.
- **Compression.** Squeezing the GDL under the ribs closes its pores. A strain of 20 %, the nominal value of a commercial stack [23], costs 5 mV at 0.8 A cm⁻². The default is zero, as calibrated.

Checks:
- **Against the resistance model.** The two voltages agree to within about 0.5 mV up to 0.6 A cm⁻² and 3 mV at 1 A cm⁻², so the simpler model is sound for the voltage.
- **Grid.** The page uses 32 columns; 128 columns change the ratio of rib to channel current by 0.1 % (GCI on the finest grid 0.013 %).
- **Against a measurement.** Cho et al. [22] measured the pressure-dependent oxygen resistance of an HT-PEM cell with 1 mm channels at 160 °C and 250 kPa: 113 s m⁻¹. For that geometry, with our default GDL properties and nothing fitted, the solver gives 89 s m⁻¹, assuming ribs as wide as the channels. It has no microporous layer, which would add to it. Their pressure-independent part, 20 s m⁻¹, is far below the 130 s m⁻¹ of our film. Their electrode uses a phosphonated ionomer, while ours is calibrated to one flooded with free acid, so the film term does not carry over between electrode types.

<div id="fuelcell-rib"></div>

{% include section.html %}

## Flow fields: channels, finer channels and foam

The previous block shows what the ribs cost. This one compares four ways of feeding the cell with the same electrodes and membrane: the standard channels, finer channels with the same rib share, a rib-free nickel foam on the GDL, and the foam with the GDL replaced by a thin carbon-nanotube sheet, as built by Cho et al. [22].

- **Foam model.** The whole face of the GDL is open, so there is no sideways path for oxygen or heat. The gas in the foam is taken as a uniform stream that loses oxygen through one face, which gives a resistance of H/3D<sub>eff</sub>. Heat crosses the full contact area and then the foam, whose conductivity is taken as a third of the solid share times that of nickel (2.4 W m⁻¹ K⁻¹).
  Porosity and permeability follow the thickness of the pressed foam, from the X-ray tomography of Wu et al. [24].
- **At moderate load the flow field hardly matters.** At 0.4 A cm⁻² the four differ by about 5 mV at most.
- **Near the limiting current it does.** At 0.8 A cm⁻² finer channels gain 11 mV, foam 17 mV and foam without a GDL 25 mV; at 1 A cm⁻² the gains are 43, 60 and 79 mV. The acid film still holds most of the oxygen resistance, and no flow field changes that.
- **The gain costs pressure drop.** At 0.8 A cm⁻² straight channels need about 40 Pa, finer ones 95 Pa and the foam about 1490 Pa. Folded into five passes, the standard channels need 1070 Pa and the finer ones 2380 Pa. The flow work for the foam is about 1 mW cm⁻², or 2 mW cm⁻² with a blower of 50 % efficiency, against a gain of 14 mW cm⁻² in cell power.
- **With another electrode.** The second button lowers the film resistance to 20 s m⁻¹, the pressure-independent value that Cho et al. measured with a phosphonated ionomer. The limiting current moves far out, and at 0.8 A cm⁻² the foam gains only about 5 mV. The flow field matters again at higher current: the foam gains 11 mV at 1.5 A cm⁻² and 19 mV at 2 A cm⁻².

Check against the measured pressure-dependent oxygen resistances of [22] (160 °C, 250 kPa, 1 mm channels). The absolute values include a part inside the electrode that is common to all cells, so the differences are the fair test. The last column varies the GDL thickness (270–320 μm), porosity (0.5–0.7) and in-plane diffusivity ratio (1–3), one at a time:

| Change | Measured (s m⁻¹) | Model, default GDL (s m⁻¹) | Model, GDL range (s m⁻¹) |
|---|---|---|---|
| Remove the GDL (foam cells) | 34 | 38 | 30–50 |
| Remove the ribs (cells with a GDL) | 20 | 38 | 28–47 |

The model gets the GDL about right and overstates the ribs by nearly a factor of two. A single serpentine drives some gas through the GDL under the ribs, which would explain part of this and which the model leaves out. The gains of the foam over channels shown here are therefore upper estimates. The much larger gain in power that [22] report also comes from changes in the catalyst layer, which are not modelled.
For the 5 cm² cell of [22] with one serpentine channel, the pressure model gives about four times the drop of the foam, in line with their finding that the pressed foam needs less pressure than the serpentine.
Gas maldistribution, bends and manifolds, the electrical contact (taken as equal; [22] find that of graphene-coated foam comparable with graphite) and corrosion of nickel in hot phosphoric acid are not included.

<div id="fuelcell-flow"></div>

{% include section.html %}

## Operating temperature and acid life

A hotter cell gives a higher voltage and loses its phosphoric acid faster. This block puts the two side by side.

- **Voltage.** The model gains 12–15 mV for every 10 K at 0.2–0.3 A cm⁻². Oono et al., as reviewed in [19] (§4.2.2), measured about 10 mV per 10 K between 140 and 200 °C.
- **Acid loss.** Evaporation dominates the loss of acid from the cell [20] (§8.6). As an upper bound, both exhaust streams are taken to leave saturated with acid vapour at the hottest catalyst-layer temperature. The vapour pressure is an Arrhenius line through 0.66 µbar at 160 °C and 3.5 µbar at 190 °C, set by the loss rates in [21]. That review prints the rates in mg m⁻² s⁻¹; its own vapour pressures give µg, which is used here.
- **Acid life.** This is the time to evaporate an inventory of 36 mg cm⁻². Measured losses are lower than the saturated bound: under 1 µg m⁻² s⁻¹ at 150–160 °C [20], against 3.6 for saturated exhaust. The second curve scales the bound by 0.185, which reproduces the estimate in [20] of 50,000 h at 160 °C and 0.6 A cm⁻². That estimate takes the cell at 160 °C throughout; our hottest catalyst layer runs above the coolant inlet at 0.6 A cm⁻², which brings the scaled life down to about 30,000 h.
- **The trade.** At 0.6 A cm⁻², going from 160 to 180 °C gains 36 mV and cuts the acid life by a factor of 2.9. Measured losses rose by 2.0–2.5 times over the same step [21].

A cell fails well before the last of its acid is gone, so read these as relative lifetimes; the next block takes half the inventory as the end. Washing-out of acid by liquid water in cold starts, acid migration, and Pt and carbon degradation are not included. The absolute voltage is calibrated at 160 °C, so its values far from that temperature are less certain.

<div id="fuelcell-temp"></div>

{% include section.html %}

## Decay over thousands of hours

This block puts the slow losses together and follows the cell voltage for up to 40,000 h of operation at constant current.

- **Platinum growth.** Particles grow as dⁿ − d<sub>0</sub>ⁿ ∝ t, and the exchange current density falls with the surface area, as d<sub>0</sub>/d. The sizes measured by Oono et al. set n = 3, classical ripening: from 3.8 to 4.1 nm in 1029 h at 150 °C [32], and from 4.6 to 7.9 nm in 17,860 h [25]. Platinum on graphitised carbon in hot phosphoric acid behaved differently, with a fast start and then very slow growth (n ≈ 11, 88 kJ mol⁻¹ [29]); the second pair of buttons switches to it. Both laws use 88 kJ mol⁻¹. With n = 3, the sizes after 1000 h at 150 and 190 °C [32] give 91.
- **Acid loss.** The acid evaporates at the scaled rate of the previous block. The membrane conductivity falls as the acid left to the power 0.7, set by the resistance rise of a cell of Søndergaard et al. [27]. Those cells turned to rapid decay with about half of the doping acid left, so the model stops there. Plain PBI that is not cross-linked gives up earlier: see the test at three temperatures below.
- **Start-stops.** Each one costs a fixed voltage: 200 µV without protection [28], or 26 µV in a stack that purged the anode with inert gas and used up the oxygen at the cathode at each stop ([21], Table 1; steady decay included). A nitrogen purge alone is not enough: a cell purged with nitrogen and left to cool to 25 °C every night lost about 600 µV per cycle, steady decay included [21]. Both are values at 0.2–0.25 A cm⁻². The damage is mainly to oxygen transport [28], so the loss at higher current will be larger.
- **Unresolved losses.** The other losses, such as acid leaving the catalyst layer and carbon corrosion, are lumped into one constant rate.

The curves show two cells, because published steady decay rates differ by a factor of about six:
- **Aged as in the long test.** Oono et al. [25, 32] ran cells with plain PBI membranes at 150 °C and 0.2 A cm⁻². The voltage peaked after about 500 h, fell slowly until about 14,000 h and then faster, to 68 mV below the peak at 17,860 h. The membrane explains the last part: it thinned from about 37 µm at 12,000 h to 21 µm at the end, and the hydrogen leak rose steeply. The curve here is therefore fitted only to the slow part, from 1000 to 14,000 h, where the cell lost 38 mV and the model gives 36 mV. **Platinum growth accounts for 20 mV of that, about half of the measured loss**, and acid loss for 3 mV. The other 13 mV set the unresolved rate, 1.0 µV h⁻¹. The split depends on the growth law: with n = 11 platinum takes 11 mV.
- **Best reported.** Pingitore et al. [26] lost only 0.69 µV h⁻¹ over 17,500 h at 160 °C. The whole loss is put on platinum here, which then keeps 78 % of its area.

At 0.4 A cm⁻² and 160 °C, with 10 stops per 1000 h protected in that way, the cell loses 15–45 mV in 10,000 h. A cell aged as in the long test passes 10 % loss after about 14,300 h; the best one does not reach it before half the acid is gone, at about 28,000 h. That point comes at 65,000 h at 0.2 A cm⁻² and at 5,200 h at 180 °C and 0.6 A cm⁻². With 40 unprotected stops per 1000 h the stops become the largest loss: 80 mV in 10,000 h.

Against tests that did not set the two curves. Where a test also supplied a constant, the table says so:

| Test | Measured | Model, best to aged |
|---|---|---|
| Steady, 160 °C, 0.2 A cm⁻², 6000 h [28] | about 30 mV | 6–27 mV |
| Same with 240 unprotected stops [28] (the loss per stop comes from this test) | about 66 mV | 54–75 mV |
| 157 daily stops, 180 °C, 0.2 A cm⁻², 4000 h ([21], Table 1) | about 76 mV | 41–66 mV |
| Thin m-PBI membrane, 160 °C, 0.6 A cm⁻² [27]: turn to rapid decay (the half-inventory limit comes from this study) | 4200 h | 2500–3100 h |
| Same cell: loss up to the turn (the conductivity law comes from its resistance) | 50 mV | 64–79 mV |
| Reformate, 160 °C, 0.4 A cm⁻², 12,000 h [31] | about 112 mV | 14–47 mV |
| Cross-linked AB-PBI, 150 °C, 0.2 A cm⁻², 1500 to 17,500 h [32] | 32 mV, mostly at two shutdowns | 11–41 mV |
| Plain PBI, 170 °C, 0.2 A cm⁻², 500 to 4400 h [32] | 29 mV | 8–25 mV |
| Plain PBI, 190 °C, 0.2 A cm⁻², 250 to 1000 h [32] | 19 mV, partly from a gas stoppage | 4–14 mV |

The three cells with plain PBI also show when the membrane gives up. The time at which the model has lost a quarter of the acid follows the measured turn over a factor of fourteen in time:

| Plain PBI, 0.2 A cm⁻² [25, 32] | Measured turn to faster decay | Model, a quarter of the acid gone | Model, half gone |
|---|---|---|---|
| 150 °C | about 14,000 h | 14,300 h | 28,500 h |
| 170 °C | about 5000 h | 4400 h | 8900 h |
| 190 °C | about 1000 h | 1500 h | 3100 h |

The cross-linked AB-PBI cell ran for 17,500 h at 150 °C without such a turn, which fits the half-inventory limit. The charts mark both points.

The aged curve is close to the steady hydrogen tests at 150–160 °C. At 170–190 °C and with daily stops at 180 °C the measured losses lie above the band by about 4–10 mV. The reformate test lost more than twice the upper end, so fuel impurities or the higher load do harm that is missing here. At 150 °C the measured resistance stayed flat up to 12,000 h, where the model lets it rise, while at 170 °C it rose faster than in the model.
For [27] the inventory is our estimate from the 40 µm membrane and its doping level (15.7 mg cm⁻²), with stoichiometries of 2 for hydrogen and 4–5 for air. For [25, 32] it is 19 mg cm⁻², from the 78 % doping level, with stoichiometries of 3.7; the voltage losses and turning points of these tests are read from the published graphs.
Treat the band as the spread between cells, not as a confidence interval. Load cycling, long periods at open circuit, liquid water, membrane failure and changes of the decay rate with cell voltage are not included.

<div id="fuelcell-age"></div>

{% include section.html %}

## Load-step transient

Wang et al. [12] found in a two-dimensional PEMFC model that the cathode catalyst layer overshoots its final temperature after a step in load, and that the overshoot shrinks at higher temperature and with wider channels relative to the ribs [7] (§10.9.4).
This block asks the same question of our cell. The current steps from one value to another at t = 0, with the reactant flows following at constant stoichiometry. The through-plane network of every segment is marched in time with a second-order variable-step scheme (BDF2), with the steps growing geometrically from 0.1 ms to 120 s (125 steps).
The electrochemistry, the double layers and the channel gas are taken as quasi-static (time constants of milliseconds to about 0.1 s). The coolant is also quasi-static, as in the impedance model.

For the default step from 0.2 to 0.6 A cm⁻²:
- **Voltage.** The voltage drops at once from 0.648 to 0.499 V, then recovers by 5.8 mV as the cell warms.
- **Temperature.** The hottest catalyst layer rises from 162.3 to 168.6 °C, in two stages that match the two thermal relaxations in the impedance spectrum. First the MEA heats against the plates, within about a second; then the whole cell heats with the coolant, over several seconds (63 % of the rise after 4.8 s).
- **No overshoot**, for steps up or down. In this model the heat source falls by less than 1 % as the cell warms and the voltage recovers, and an RC ladder driven by a heat step rises monotonically.
  The overshoot in [12] comes from a model that resolves the channel and rib in two dimensions during the transient; our through-plane network does not, so it cannot reproduce that mechanism. A sudden lack of air would also change the answer: the flows here follow the load instantly.

The model's own checks:
- **End state.** After 120 s the transient reaches the steady solution at the new current to within 10⁻⁶ K.
- **Time steps.** Halving the time steps twice changes the catalyst-layer temperature by less than 0.02 K and the voltage by less than 0.01 mV at any time.
- **Agreement with the impedance.** For a small step at fixed flows (0.4 to 0.402 A cm⁻²), the voltage recovery equals the thermal-coupling term of the impedance times the step, to within 0.6 %. The remaining gap is the direct temperature dependence of the heat sources, which the impedance model neglects.
  Before the heat-source correction described under Electrochemical impedance, this check was off by about 6 %.

<div id="fuelcell-step"></div>

{% include section.html %}

## Electrochemical impedance

The same model also predicts the impedance spectrum a frequency-response analyser would measure on this cell.
The converged steady state is linearised and solved in the frequency domain at fixed reactant flows and coolant inlet temperature, from 1 mHz to 100 kHz:

- **Electrodes.** The charge-transfer resistances follow from the calibrated kinetics. Each electrode has a double layer modelled as a constant-phase element: 10.9 mF cm⁻², taken from a model fit to HT-PEMFC spectra [5], with n = 0.9.
- **Oxygen transport.** Oxygen diffuses through the GDL and the phosphoric acid film (finite-length Warburg elements). Oxygen depletion and water build-up along the channel use the gas hold-up of 1 mm deep channels [5]. That channel term gives the low-frequency mass-transport arc, which measured HT-PEMFC spectra show near 1 Hz [4].
- **Thermal coupling.** A current perturbation changes the heat released in each layer. The resulting temperature wave through the equivalent thermal network above, and the slower warming of the coolant along the cell, feed back on the Nernst potential, the ORR kinetics and the membrane conductivity. The spectrum is computed with and without this coupling, so its contribution can be read on its own.

<div id="fuelcell-eis"></div>

At the default operating point the thermal coupling lowers the low-frequency resistance by about 5 % of the polarisation resistance. It appears as a small inductive loop below about 0.1 Hz: a warmer cell has faster kinetics and a more conductive membrane, so the voltage partly recovers after a current step. Such low-frequency inductive loops are usually attributed to adsorbed intermediates or to water transport [6]. The model shows that heating of the cell alone gives the same signature in HT-PEMFCs, at frequencies set by the thermal network and by the coolant flow.

The model's own checks:
- **DC limit.** At low frequency the computed impedance (0.514 Ω cm² at 0.4 A cm⁻²) agrees within 0.03 % with the slope of the steady model at fixed flows, found by finite differences, and within 0.1 % at 0.8 A cm⁻².
  This needed one correction, found through the load-step check below. When the current rises, the oxygen and water mole fractions along the channel change too, and so does the heat they release (through the Nernst potential and the ORR overpotential). Leaving that out made the thermal term about 6 % too small and the DC mismatch 0.2 %. The heat sources now follow the local composition as well as the current.
  The temperature-dependent film resistance needed a second correction. At fixed current, a warmer cell releases less heat, because its voltage is higher. This feedback was missing from the impedance and was negligible until the film resistance depended on temperature, when it left the DC limit 0.3 % low at 0.8 A cm⁻². It is now closed for the cathode and anode catalyst layers and the membrane. Its size agrees with the steady model to within 0.2 % of itself, checked by solving the steady model with the heat sources frozen at their base temperatures. The remaining 0.1 % at 0.8 A cm⁻² is in the isothermal response of the channel and does not change with the number of segments.
- **HFR.** The impedance tends to the HFR of the steady model (0.088 Ω cm²). At 100 kHz the catalyst-layer transmission line still adds about 4 mΩ cm², the tail of its 45° branch; at 10 MHz this falls to below 1 mΩ cm².
- **Grid.** Along the channel the perturbation equations are solved with a second-order box scheme. At 0.6 A cm⁻² the impedance at 0.01 Hz and 1 Hz and the thermal contribution all have GCI below 0.01 % for 40 segments and 8 volumes per layer, with observed orders between 1.8 and 2.4.

The double-layer capacitance, the CPE exponent and the time constant of the acid film are literature or assumed values, not fitted to our cells. The predicted ORR arc peaks at a higher frequency than in measured spectra (near 170 Hz against 10–50 Hz [4]).
Adding proton transport in the catalyst layer does not close this gap. The transmission line adds a 45° branch on the high-frequency side of the arc and a proton resistance R<sub>p</sub>/3 at DC. But the arc's peak stays at about 1/(2π R<sub>ct</sub> C<sub>dl</sub>) for any R<sub>p</sub> up to 0.1 Ω cm², and moves only slightly at 0.4 Ω cm². This agrees with the model fit of Vang et al., where a lower catalyst-layer conductivity steepened the polarisation curve but barely changed the high-frequency part of the spectrum [5].
The gap therefore points to the double-layer capacitance. A measured arc at 30 Hz would need about five times the value used here (about 55 mF cm⁻²). A slower acid film does not help: its resistance is small next to R<sub>ct</sub> at this current, so even a film time constant 50 times longer leaves the peak where it is. Fitting these parameters to measured spectra of our own MEAs is the next step.

{% include section.html %}

## Fault fingerprints

The review by Wang et al. [6] collects how common fuel-cell faults change the Nyquist plot (their Table 3). The same model can produce these fingerprints for an HT-PEM cell, so each signature can be traced to a physical cause.
Every fault is a change of model parameters scaled by a severity from 0 to 1:

- **Phosphoric acid loss:** the membrane conductivity falls.
- **Catalyst (ECSA) loss:** the ORR exchange current density falls.
- **Carbon corrosion of the cathode:** a smaller part of the active area is lost, the O₂ transport resistance of the acid film rises, the contact resistance rises and the double-layer capacitance falls.
- **Air starvation:** the air stoichiometry falls.
- **CO poisoning of the anode:** CO covers a fraction θ of the Pt. Hydrogen oxidation needs two free sites, so the anode gains a resistance proportional to 1/(1 − θ)² − 1. Its size is fitted to a measured CO loss on the [methanol reformate page]({{ '/reformate-htpem/' | relative_url }}). Half severity (θ = 0.35) corresponds to about 1.4 % CO in hydrogen at 160 °C, and full severity (θ = 0.7) to about 9 % at 130 °C.
- **Coolant flow loss and degraded plate/GDL thermal contact:** these two thermal faults are not in the review, but the thermal network makes them visible.

Apart from the size of the CO resistance, the parameter changes are illustrative and not fitted to aged cells. What the model gives is the direction and relative size of each fingerprint.
Two published ageing studies show how far real cells go on these scales:
- **Acid loss.** A commercial 10-cell stack aged by start–stop cycles and long standby lost 28–29 % of the mass of its electrode assemblies, attributed mainly to acid, and its ohmic resistance rose by 94 % [23]. In the model that is the top of the severity scale (HFR up 98 %).
- **ECSA loss.** After 17,800 h at 150 °C, 58 % of the platinum area was left, for an estimated loss of 24 mV [20] (§8.6). The model gives 27 mV for the same area loss, at a severity of about 50 %.

<div id="fuelcell-faults"></div>

How the fingerprints compare with the review's table:

- **Matches.**
  - Acid loss moves the HFR, so the whole spectrum shifts right.
  - Air starvation enlarges the low-frequency channel arc.
  - Carbon corrosion raises the resistance at every frequency.
- **CO poisoning.** CO enlarges the electrode arc and leaves the HFR unchanged, so the charge-transfer resistance rises as in the review. The frequencies differ. The review places the change above about 100 Hz, whereas in the model most of it lies below about 300 Hz and reaches down to DC. At high severity the peak of the arc moves to lower frequency. The position depends on the double-layer capacitance of the anode, which is assumed equal to that of the cathode.
- **ECSA loss.** In the model, ECSA loss on its own barely changes the spectrum. With Tafel kinetics the charge-transfer resistance is the Tafel slope divided by the current, whatever the exchange current density. So losing active area costs voltage at the same current but leaves R_ct almost unchanged; only the small temperature change moves it. The growth of R_ct reported for degraded catalysts therefore points to other mechanisms that come with it, such as a higher proton resistance or worse O₂ transport in a corroded catalyst layer. At a fixed current, EIS alone may miss pure ECSA loss, but the voltage-loss curve below shows it clearly.
- **Thermal faults.** They leave the HFR and the electrode and channel arcs almost unchanged. Their signature is a larger low-frequency inductive loop, the thermal contribution, together with a hotter cell. This gives a way to detect cooling problems from the electrical spectrum.

The voltage-loss chart adds a second, cheaper diagnosis that needs only two polarisation curves: ΔV = V<sub>healthy</sub> − V<sub>faulted</sub>, plotted against current density [7] (§7.6.2.5).
Its shape points to the kind of loss:
- **Flat line:** lost catalyst area.
- **Straight line through the origin:** higher resistance, in the membrane, the contacts or the anode.
- **Steepening near the limiting current:** mass transport.

The chart draws a straight line through the low- and mid-current points and reads the shape from where the high-current end falls against it. The last column of the matrix gives the result for every fault. In the model:
- **ECSA loss** gives the flat line (about 25 mV at every current), although its impedance barely moves.
- **Acid loss** gives the ohmic ramp.
- **Carbon corrosion and air starvation** both steepen at high current.
- **CO poisoning** also gives a straight line through the origin, because its loss is proportional to current. The curve alone cannot tell it from acid loss. The impedance can: acid loss raises the HFR, whereas CO leaves the HFR unchanged and enlarges the electrode arc. Measured CO losses rise faster than in proportion to current once they are large, which the model leaves out.
- **Thermal faults** change the voltage by less than 3 mV. They show up only in the temperatures and the impedance.

The two diagnoses complement each other: the polarisation curve separates ECSA loss from the rest, and the spectrum separates the thermal faults and tells corrosion from starvation, and acid loss from CO poisoning, by the HFR.

{% include section.html %}

## Limits of the model

The steady model is one-dimensional through the thickness. It sees the rib/channel pattern only through two spreading resistances in the GDL, one for heat and one for oxygen. It does not include liquid water (there is none at 160 °C) or phosphoric acid migration, and the thermal properties are typical literature values rather than measurements on our cells.
The impedance is a small-signal linearisation: it treats the heat sources and the coolant as quasi-static and does not include the inductance of the cables or the test rig.
The cathode catalyst layer is a linear transmission line with a uniform reaction rate across its thickness. This holds while ν² = R<sub>p</sub> i / b stays below about 1, which with the default R<sub>p</sub> means up to about 1 A cm⁻². Proton transport in the anode catalyst layer is not resolved.
In the cell model, the impedance and the load step, the spreading of heat and oxygen between channel and rib enters only as resistances. For oxygen the resistance comes from the solution at the limiting current; the point-by-point solution above shows that this costs at most about 3 mV up to 1 A cm⁻². That solution takes the heat as leaving equally through both GDLs, neglects conduction along the membrane, and leaves out the sideways flow of electrons to the ribs, which costs 1–2 mV or less at 1 A cm⁻² in a GDL that conducts at least five times better in-plane. Compression under the ribs changes only the oxygen diffusivity. Acid pushed out from under the ribs, which [22] suspects, is not modelled.
Thermal properties are taken as independent of temperature.
The water-vapour term in the membrane conductivity is extrapolated: the data behind it start at 5 % RH, while the cell runs between 0.2 and 3 %. The membrane is taken to see the cathode-channel humidity, an upper bound, because the anode gas is dry. The proton conductivity of the acid in the catalyst layer keeps the plain Arrhenius form. Siegel et al. found that an Arrhenius membrane conductivity fitted near 150–160 °C overpredicts it at higher temperatures [19] (§4.2.1), so results above about 170 °C carry more uncertainty.
It is a calibrated engineering model for trends and design studies, not a validated prediction for a specific stack.

## References

1. Celtec-P1000 MEA performance data at 160 °C, H₂/air 1.2/2.0, ambient pressure, as reported in DOE/OSTI technical report 936594.
2. Membrane conductivity of acid-doped PBI, up to about 0.13 S cm⁻¹ at 160 °C for high doping levels.
3. I. B. Celik, U. Ghia, P. J. Roache, C. J. Freitas, H. Coleman and P. E. Raad, "Procedure for estimation and reporting of uncertainty due to discretization in CFD applications", *Journal of Fluids Engineering* 130 (2008) 078001.
4. A. Weiß, S. Schindler, S. Galbiati, M. A. Danzer and R. Zeis, "Distribution of relaxation times analysis of high-temperature PEM fuel cell impedance spectra", *Electrochimica Acta* 230 (2017) 391–398.
5. J. R. Vang, F. Zhou, S. J. Andreasen and S. K. Kær, "Estimating important electrode parameters of high temperature PEM fuel cells by fitting a model to polarisation curves and impedance spectra", *ECS Transactions* (2015).
6. N. Wang, X. Yang, H. Meng et al., "Review of on-line fuel cell fault diagnosis based on EIS", *Energy Storage Science and Technology* 15 (2026) 3803–3823.
7. M. Shams and M. Ghasabehi, *PEM Fuel Cells Performance: Simulation and Optimization by AI*, Elsevier (2026): energy source terms, Table 3.2; voltage-loss diagnosis, §7.6.2.5.
8. M. Eikerling and A. A. Kornyshev, "Electrochemical impedance of the cathode catalyst layer in polymer electrolyte fuel cells", *Journal of Electroanalytical Chemistry* 475 (1999) 107–123.
9. O. Burheim, S. Kjelstrup, J. G. Pharoah, P. J. S. Vie and S. Møller-Holst, "Calculation of reversible electrode heats in the proton exchange membrane fuel cell from calorimetric measurements", *Electrochimica Acta* 56 (2011), doi:10.1016/j.electacta.2011.01.034.
10. S. Kjelstrup, P. J. S. Vie, L. Akyalçın, P. Zefaniya, J. G. Pharoah and O. S. Burheim, "The Seebeck coefficient and the Peltier effect in a polymer electrolyte membrane cell with two hydrogen electrodes", *Electrochimica Acta* 99 (2013) 166–175.
11. H. Sadeghifar, N. Djilali and M. Bahrami, "Effect of polytetrafluoroethylene (PTFE) and micro porous layer (MPL) on thermal conductivity of fuel cell gas diffusion layers: modeling and experiments", *Journal of Power Sources* 248 (2014) 632–641.
12. Q. Wang, F. Tang, B. Li, H. Dai, J. P. Zheng, C. Zhang and P. Ming, "Study on the thermal transient of cathode catalyst layer in proton exchange membrane fuel cell under dynamic loading with a two-dimensional model", *Chemical Engineering Journal* 433 (2022) 133667.
13. M. Cimenti and J. Stumper, "Voltage loss breakdown in PEM fuel cells", in J. Jankovic and J. Stumper (eds), *PEM Fuel Cells: Characterization and Modeling*, De Gruyter, Berlin (2023), ch. 9.
14. K. Jiao and X. Li, "A three-dimensional non-isothermal model of high temperature proton exchange membrane fuel cells with phosphoric acid doped polybenzimidazole membranes", *Fuel Cells* 10 (2010) 351–362, fitted to the conductivity data of Y.-L. Ma, J. S. Wainright, M. H. Litt and R. F. Savinell, *J. Electrochem. Soc.* 151 (2004) A8. The coefficients of the humidity factor were taken from a later reproduction of the fit.
15. Q. Li, H. A. Hjuler and N. J. Bjerrum, "Phosphoric acid doped polybenzimidazole membranes: physiochemical characterization and fuel cell applications", *J. Appl. Electrochem.* 31 (2001) 773–779.
16. J. Tang, C. Su and Z. Shao, "Design of HT-PEMFC devices", in T. Mori et al. (eds), *Design of Active Key Interfaces in Fuel Cells*, Springer, Singapore (2024), pp. 155ff.
17. B. R. Scharifker, P. Zelenay and J. O'M. Bockris, "The kinetics of oxygen reduction in molten phosphoric acid at high temperatures", *J. Electrochem. Soc.* 134 (1987) 2714–2725.
18. K. Klinedinst, J. A. S. Bett, J. Macdonald and P. Stonehart, "Oxygen solubility and diffusivity in hot concentrated H₃PO₄", *J. Electroanal. Chem.* 57 (1974) 281–289.
19. S. Pasupathi et al., *Recent Advances in High-Temperature PEM Fuel Cells*, Academic Press (2016), ch. 4, "HT-PEMFC modeling and design".
20. S. P. Jiang and Q. Li, *Introduction to Fuel Cells: Electrochemistry and Materials*, Springer, Singapore (2022), ch. 8.
21. N. Seselj, L. N. Cleemann, T. Torres and K. Azizi, "Advancing HT-PEM fuel cell technology: durability and performance under start–stop conditions", *Journal of Materials Chemistry A* 13 (2025) 40500–40536.
22. S. Cho, S. Oh, H. Cho and S. Jang, "GDL-free high-temperature PEM fuel cells enabled by an MWCNT sheet–integrated catalyst-coated membrane and a rib-free 3D porous flow field", *Chemical Engineering Journal* 545 (2026) 179790.
23. Z. Fu, W. Dou, J. Xiang, Y. Xing, Y. Li and H. Li, "Post-mortem analysis of a commercial 10-cell high-temperature proton exchange membrane fuel cell stack aged under realistic operating conditions", *Journal of Power Sources* 693 (2026) 241151.
24. Y. Wu, X. Lu, J. I. S. Cho, L. Rasha, M. Whiteley, T. P. Neville, R. Ziesche, N. Kardjilov, H. Markötter, I. Manke, X. Zhang, P. R. Shearing and D. J. L. Brett, "Multi-length scale characterization of compression on metal foam flow-field based fuel cells using X-ray computed tomography and neutron radiography", *Energy Conversion and Management* 230 (2021) 113785.
25. Y. Oono, A. Sounai and M. Hori, "Long-term cell degradation mechanism in high-temperature proton exchange membrane fuel cells", *Journal of Power Sources* 210 (2012) 366–373.
26. A. T. Pingitore, F. Huang, G. Qian and B. C. Benicewicz, "Durable high polymer content m/p-polybenzimidazole membranes for extended lifetime electrochemical devices", *ACS Applied Energy Materials* 2 (2019) 1720–1726, as reported in [20].
27. T. Søndergaard, L. N. Cleemann, H. Becker, T. Steenberg, H. A. Hjuler, L. Seerup, Q. Li and J. O. Jensen, "Long-term durability of PBI-based HT-PEM fuel cells: effect of operating parameters", *Journal of the Electrochemical Society* 165 (2018) F3053–F3062.
28. T. J. Schmidt and J. Baurmeister, "Properties of high-temperature PEFC Celtec-P 1000 MEAs in start/stop operation mode", *Journal of Power Sources* 176 (2008) 428–434.
29. P. Stonehart and J. Hochmuth, *Survey on Aging of Electrodes and Electrocatalysts in Phosphoric Acid Fuel Cells*, NASA contract DEN 3-176 (1981), citing Bett et al. for platinum on graphitised carbon.
30. J. Zhang, D. Aili, S. Lu, Q. Li and S. P. Jiang, "Advancement toward polymer electrolyte membrane fuel cells at elevated temperatures", *Research* 2020 (2020) 9089405.
31. H. A. Hjuler et al., "Durability studies on PBI based high temperature PEMFC", *ECS Transactions* 104 (8) (2021) 403–413.
32. Y. Oono, "Study on cell performance and durability of high-temperature proton exchange membrane fuel cells", doctoral dissertation, December 2013, chapters 3 and 6.

{% include section.html %}

{%
  include button.html
  link="research"
  text="Our research on hydrogen fuel cells for clean aviation"
  icon="fa-solid fa-arrow-right"
  flip=true
  style="bare"
%}
