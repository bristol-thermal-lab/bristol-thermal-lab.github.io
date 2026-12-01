---
title: Heat pipe operating limits
description: Interactive 3D cutaway and live calculator for the five operating limits of a sintered copper–water heat pipe, validated against published catalogue and experimental data.
---

# {% include icon.html icon="fa-solid fa-cube" %}Sintered copper–water heat pipe: how much heat can it carry?

A heat pipe moves heat as latent heat: water boils in the evaporator, the vapour flows to the condenser and condenses, and the sintered copper wick pumps the liquid back by capillary action.
Its capacity is not set by thermal conductivity but by whichever of five physical limits is reached first.
The model below evaluates all five for a 5–8 mm round pipe of the kind used in laptops, servers and power-electronics heat sinks.
Every number is computed live from the equations further down; only the moving particles are illustrative.

Drag to orbit, scroll or pinch to zoom. Raise the heat load past Q<sub>max</sub> to see the evaporator dry out, or tilt the pipe so the evaporator sits above the condenser and the wick must lift the liquid against gravity.

<style>
  #heatpipe-3d { position: relative; margin: 28px 0 8px; border: 1px solid var(--light-gray); border-radius: 10px; background: color-mix(in srgb, var(--background-alt) 55%, transparent); overflow: hidden; text-align: left; }
  #heatpipe-3d .hp-stage { position: relative; width: 100%; aspect-ratio: 16 / 9; max-height: 74vh; min-height: 320px; touch-action: none; }
  #heatpipe-3d .hp-stage.hp-nogl { aspect-ratio: auto; min-height: 150px; padding: 18px; }
  #heatpipe-3d .hp-stage canvas { display: block; width: 100%; height: 100%; cursor: grab; }
  #heatpipe-3d .hp-stage canvas:active { cursor: grabbing; }
  #heatpipe-3d .hp-tags { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
  #heatpipe-3d .hp-tag { position: absolute; transform: translate(-50%, calc(-100% - var(--lead, 8px))); font-family: var(--code); font-size: 11px; letter-spacing: 0.5px; color: var(--text); background: var(--panel); border: 1px solid var(--light-gray); border-radius: 4px; padding: 2px 7px; white-space: nowrap; }
  #heatpipe-3d .hp-tag::after { content: ""; position: absolute; left: 50%; top: 100%; width: 1px; height: var(--lead, 8px); background: var(--gray); }
  #heatpipe-3d .hp-legend, #heatpipe-3d .hp-readout { position: absolute; top: 10px; background: var(--panel); border: 1px solid var(--light-gray); border-radius: 6px; padding: 7px 10px; font-size: 12px; line-height: 1.55; color: var(--text); pointer-events: none; }
  #heatpipe-3d .hp-legend { left: 10px; display: grid; gap: 1px; font-family: var(--code); font-size: 11px; }
  #heatpipe-3d .hp-legend em { font-style: normal; color: var(--gray); }
  #heatpipe-3d .hp-legend i, .hp-key i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: -1px; }
  #heatpipe-3d .hp-readout { right: 10px; max-width: min(360px, 50%); }
  #heatpipe-3d .hp-readout b { font-weight: 600; }
  #heatpipe-3d .hp-readout .hp-dim { color: var(--gray); font-family: var(--code); font-size: 11px; }
  .hp-ok { color: #5e8a6a; }
  .hp-bad { color: #d0583f; }
  #heatpipe-3d .hp-ui { display: flex; flex-wrap: wrap; gap: 10px 18px; align-items: center; padding: 12px 14px; border-top: 1px solid var(--light-gray); background: var(--panel); }
  .hp-field { display: inline-flex; align-items: center; gap: 8px; font-family: var(--code); font-size: 12px; color: var(--gray); }
  .hp-slider input { width: 130px; accent-color: var(--primary); }
  .hp-slider b { color: var(--text); font-weight: 500; min-width: 64px; }
  .hp-group { display: inline-flex; border: 1px solid var(--light-gray); border-radius: 6px; overflow: hidden; }
  .hp-group button, .hp-reset { font-family: var(--code); font-size: 12px; color: var(--gray); background: transparent; border: 0; border-right: 1px solid var(--light-gray); padding: 6px 9px; cursor: pointer; }
  .hp-group button:last-child { border-right: 0; }
  .hp-group button:hover, .hp-reset:hover { color: var(--text); }
  .hp-group button[aria-pressed="true"] { color: var(--text); background: color-mix(in srgb, var(--primary) 22%, transparent); }
  .hp-reset { border: 1px solid var(--light-gray); border-radius: 6px; }
  #heatpipe-3d:not(.hp-ready) { min-height: 360px; display: grid; place-items: center; color: var(--gray); font-family: var(--code); font-size: 12px; }
  #heatpipe-map, #heatpipe-validation { text-align: left; margin: 14px 0 6px; }
  .hp-fig { position: relative; border: 1px solid var(--light-gray); border-radius: 10px; overflow: hidden; background: color-mix(in srgb, var(--background-alt) 40%, transparent); }
  .hp-fig canvas { display: block; width: 100%; }
  .hp-tip { display: none; position: absolute; top: 14px; background: var(--panel); border: 1px solid var(--light-gray); border-radius: 6px; padding: 6px 9px; font-family: var(--code); font-size: 11px; line-height: 1.6; pointer-events: none; color: var(--text); }
  .hp-tip i { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 5px; }
  .hp-key { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 10px 0 0; padding: 0; list-style: none; font-size: 0.9rem; color: var(--dark-gray); }
  .hp-key .hp-env { background: var(--text); height: 3px; width: 16px; vertical-align: 3px; }
  .hp-key .hp-op { width: 10px; height: 10px; border-radius: 50%; border: 2px solid var(--text); background: transparent; }
  .hp-key .hp-dot { border-radius: 50%; background: #6c8391; }
  .hp-key .hp-sq { background: #c77d70; }
  .hp-key .hp-band { background: var(--gray); opacity: 0.3; width: 16px; }
  #validation-table + table td:nth-child(n+2), .hp-num td:nth-child(n+2) { font-variant-numeric: tabular-nums; }
  table th, table td { text-align: left; vertical-align: top; }
  @media (max-width: 700px) {
    #heatpipe-3d .hp-stage { aspect-ratio: 1 / 1; min-height: 300px; }
    #heatpipe-3d .hp-tag { font-size: 9px; padding: 1px 5px; }
    #heatpipe-3d .hp-legend { font-size: 9.5px; padding: 5px 7px; }
    #heatpipe-3d .hp-readout { top: auto; bottom: 10px; left: 10px; right: 10px; max-width: none; }
    .hp-slider input { width: 110px; }
  }
</style>

<div id="heatpipe-3d">Loading 3D model…</div>

## Operating-limit map

The five limits for the pipe set above, against vapour temperature. The shaded region under the black envelope is where the pipe can operate; the dot is your operating point.
Hover over the chart to read each limit, and click to move the operating temperature.

<div id="heatpipe-map"></div>

<script type="module" src="{{ '/assets/3d/heatpipe.js' | relative_url }}"></script>

For a sintered copper–water pipe between about 30 and 150 °C the capillary limit almost always governs: it sits one to two orders of magnitude below the others.
The sonic and entrainment limits close in only at low temperature, where the vapour density is small, which is why water pipes struggle at start-up from cold.
The boiling limit falls with temperature and becomes relevant only for coarse, thick wicks at high temperature.

## How the limits are calculated

**Capillary limit.** The wick can pump liquid only while its maximum capillary pressure exceeds the sum of the liquid, vapour and gravitational pressure drops along the pipe:

$$
\frac{2\sigma}{r_c} \;\ge\; \Delta P_l + \Delta P_v + \rho_l\, g\, L \sin\phi
$$

Here $$\phi$$ is the tilt, positive when the evaporator is above the condenser. With Darcy flow in the wick and fully developed flow in the vapour core, both pressure drops are linear in the heat load $$Q$$:

$$
\Delta P_l = \frac{\mu_l\, L_\mathrm{eff}}{K A_w \rho_l h_{fg}}\, Q ,
\qquad
\Delta P_v = \frac{(f_v Re_v)\, \mu_v\, L_\mathrm{eff}}{2 r_v^2 A_v \rho_v h_{fg}}\, Q ,
\qquad
L_\mathrm{eff} = L_a + \tfrac{1}{2}(L_e + L_c)
$$

so the limit has a closed form,

$$
Q_\mathrm{cap} = \frac{2\sigma / r_c - \rho_l g L \sin\phi}{\left(F_l + F_v\right) L_\mathrm{eff}} .
$$

The vapour friction factor is $$f_v Re_v = 16$$ for laminar flow. When the vapour Reynolds number $$Re_v = 2Q/(\pi r_v \mu_v h_{fg})$$ exceeds 2300 the code switches to the Blasius correlation and iterates. For the default pipe $$Re_v$$ stays below about 800 and the vapour Mach number below 0.07 above 30 °C, so laminar, incompressible vapour flow is a fair assumption; both are shown in the readout.

**Sintered wick.** For a bed of sintered spheres of diameter $$d_s$$ and porosity $$\varepsilon$$, the effective pore radius and the Blake–Kozeny permeability are

$$
r_c = 0.21\, d_s ,
\qquad
K = \frac{d_s^2\, \varepsilon^3}{150\,(1-\varepsilon)^2} .
$$

**Boiling limit.** Nucleate boiling inside the evaporator wick blocks liquid return once the superheat across the wick exceeds that needed to grow a bubble from a nucleation site of radius $$r_n$$ (taken as 0.254 µm):

$$
Q_b = \frac{2\pi L_e\, k_\mathrm{eff}\, T_v}{h_{fg}\, \rho_v \ln(r_i / r_v)} \left(\frac{2\sigma}{r_n} - \frac{2\sigma}{r_c}\right),
\qquad
k_\mathrm{eff} = k_l\, \frac{2k_l + k_s - 2(1-\varepsilon)(k_l - k_s)}{2k_l + k_s + (1-\varepsilon)(k_l - k_s)}
$$

The length is the evaporator length $$L_e$$, not the effective length, and $$k_\mathrm{eff}$$ is the Maxwell estimate for a liquid-saturated copper wick.

**Sonic, entrainment and viscous limits.** The vapour flow chokes at the evaporator exit (sonic limit, Busse), the vapour shears liquid droplets out of the wick surface (entrainment limit), or at very low vapour pressure viscous forces dominate and the vapour cannot reach the condenser (viscous limit, Busse):

$$
Q_s = 0.474\, A_v h_{fg} \sqrt{\rho_v P_v},
\qquad
Q_e = A_v h_{fg} \sqrt{\frac{\sigma \rho_v}{2 r_{h,w}}},
\qquad
Q_\mathrm{vis} = \frac{A_v r_v^2 h_{fg}\, \rho_v P_v}{16\, \mu_v L_\mathrm{eff}}
$$

with the wick surface pore radius $$r_{h,w}$$ taken as $$r_c$$. The heat pipe's capacity is the smallest of the five, $$Q_\mathrm{max} = \min(Q_\mathrm{cap}, Q_b, Q_s, Q_e, Q_\mathrm{vis})$$.

Water properties (saturation pressure, densities, viscosities, liquid conductivity, surface tension and latent heat) come from the IAPWS-95 formulation through CoolProp, tabulated every 2 °C for the page and called directly by the Python script.

## Default heat pipe

| Parameter | 5 and 6 mm pipes | 8 mm pipe |
|---|---|---|
| Wall thickness | 0.30 mm | 0.35 mm |
| Wick thickness | 0.45 mm | 0.55 mm |
| Vapour core diameter | 3.5 mm (5 mm) · 4.5 mm (6 mm) | 6.2 mm |
| Evaporator and condenser length | each 25 % of the length, at most 60 mm | same |
| Wick | sintered copper powder, 100 µm, porosity 0.50 | same |
| Derived wick properties | $$r_c$$ = 21 µm, $$K$$ = 3.3 × 10⁻¹¹ m² | same |
| Working fluid | water | water |

Commercial sintered pipes use copper powders of roughly 50–150 µm at porosities of 0.4–0.6. The defaults sit in the middle of that range; they were not fitted to the validation data below.

## Validation against published data
{: #validation-table}

The model was run, without any tuning, for commercial sintered copper–water pipes whose maximum heat transport is published, at 70 °C and horizontal.

<div id="heatpipe-validation"></div>

| Pipe | OD (mm) | Length (mm) | Catalogue Q<sub>max</sub> (W) | Model (W) | Model / catalogue |
|---|---|---|---|---|---|
| Boyd HP-CWS-R05-150 | 5 | 150 | 72 | 57 | 0.79 |
| Boyd HP-CWS-R05-200 | 5 | 200 | 52 | 43 | 0.82 |
| Boyd HP-CWS-R05-300 | 5 | 300 | 35 | 27 | 0.77 |
| Boyd HP-CWS-R06-100 | 6 | 100 | 137 | 108 | 0.79 |
| Boyd HP-CWS-R06-150 | 6 | 150 | 91 | 72 | 0.79 |
| Boyd HP-CWS-R06-200 | 6 | 200 | 69 | 54 | 0.78 |
| Boyd HP-CWS-R06-250 | 6 | 250 | 55 | 42 | 0.77 |
| Boyd HP-CWS-R06-310 | 6 | 310 | 47 | 32 | 0.69 |
| Boyd HP-CWS-R06-350 | 6 | 350 | 40 | 28 | 0.70 |
| Boyd HP-CWS-R08-100 | 8 | 100 | 199 | 180 | 0.90 |
| Boyd HP-CWS-R08-155 | 8 | 155 | 135 | 116 | 0.86 |
| Boyd HP-CWS-R08-200 | 8 | 200 | 99 | 90 | 0.91 |
| Boyd HP-CWS-R08-250 | 8 | 250 | 80 | 71 | 0.89 |
| Wakefield-Vette 5 × 100 | 5 | 100 | 32 | 86 | 2.67 |
| Wakefield-Vette 5 × 150 | 5 | 150 | 35 | 57 | 1.63 |
| Wakefield-Vette 5 × 200 | 5 | 200 | 30 | 43 | 1.43 |
| Wakefield 110583, 8 × 200 | 8 | 200 | 50 | 90 | 1.80 |

- **Boyd, 13 pipes from 5 to 8 mm and 100 to 350 mm.** The model gives 0.69–0.91 of the catalogue value (mean 0.80) and follows the drop in capacity with length. Boyd quotes its values for a gravity-aided orientation, so a horizontal prediction is expected to sit somewhat below them.
- **Wakefield-Vette.** The model is 1.4–2.7 times higher. For a nominally similar 8 × 200 mm sintered pipe Boyd quotes 99 W and Wakefield 50 W, and the Wakefield data sheets do not state the test conditions. A single catalogue "Q<sub>max</sub>" should therefore be read with about a factor-of-two spread between suppliers.
- **Laboratory test.** Wits, Groot and Jafari (2023) measured a straight 8 mm × 380 mm sintered pipe (100 µm powder, porosity 0.367, 0.85 mm wick, 65 mm evaporator and condenser) horizontally and saw the evaporator temperature rise steeply above about 20 W. With their geometry the model predicts 11–14 W at 40–60 °C, an under-prediction of 30–45 %. The authors report that their own capillary-limit model also under-predicts at the low-power end.

In short, the model is a conservative first estimate for well-made sintered pipes and sits inside the spread of published ratings. It is not a substitute for testing the assembly in its real orientation, with its real bends and flattened sections.

## What moves Q<sub>max</sub>

Changes from the default 6 mm × 200 mm pipe, horizontal, at 70 °C (Q<sub>max</sub> = 54 W, capillary-limited):

| Change | Q<sub>max</sub> | Change |
|---|---|---|
| Powder 50 µm / 150 µm / 200 µm | 27 / 81 / 107 W | −50 % / +49 % / +98 % |
| Porosity 0.40 / 0.60 | 19 / 145 W | −64 % / +169 % |
| Tilt +30° / +90° (evaporator above) | 46 / 37 W | −16 % / −31 % |
| Tilt −90° (evaporator below) | 71 W | +31 % |
| Length 150 / 300 mm | 72 / 34 W | +33 % / −37 % |
| Diameter 5 / 8 mm | 43 / 90 W | −20 % / +67 % |
| Vapour temperature 40 / 100 °C | 38 / 67 W | −30 % / +24 % |
{: .hp-num}

Porosity and powder size matter most because permeability scales with $$d_s^2$$ and steeply with porosity, while the capillary head falls only as $$1/d_s$$.
That trade-off reverses when the wick has to lift liquid against gravity: at +45° the best powder for this pipe is about 220 µm, and with the evaporator directly above the condenser it drops to about 160 µm, because a coarse wick no longer has enough capillary head to overcome the hydrostatic term.
The same tension between pumping pressure and permeability is what our [zoned-wick vapour chamber]({{ '/vapour-chamber/' | relative_url }}) resolves by using different powders in different places.

## Assumptions and limits of the model

- One-dimensional, steady, uniform heating and cooling; no bends, flattening or end effects. Bends and flattening both reduce Q<sub>max</sub>.
- The wick is ideal: spheres of one size, fully saturated, correct fill. Real wicks have a size distribution, and under- or over-filling lowers capacity.
- The boiling limit uses a nominal nucleation radius and is the least certain of the five. It also does not capture the separate local dry-out limit at very high heat flux on a small evaporator footprint.
- Vapour flow is treated as incompressible. At the capillary limit of the default pipe the vapour Mach number is about 0.06 at 30 °C and 0.13 at 10 °C, and the readout shows it so you can check other cases.
- The dry-out shown in the 3D view is a picture of where the wick empties first, not a transient simulation.

## Code

The Python script behind this page computes the same five limits, prints a table, writes CSV and plots, and reruns the validation:

```bash
pip install CoolProp numpy matplotlib
python heat_pipe_limits.py                         # 6 mm x 200 mm, horizontal
python heat_pipe_limits.py --od 8 --length 250 --tilt 30 --plot limits.png
python heat_pipe_limits.py --ds 150 --eps 0.55 --csv limits.csv
python heat_pipe_limits.py --validate              # catalogue comparison above
```

{%
  include button.html
  link="tools/heat_pipe_limits.py"
  text="Download heat_pipe_limits.py"
  icon="fa-solid fa-download"
  style="bare"
%}

{%
  include button.html
  link="https://github.com/bristol-thermal-lab/bristol-thermal-lab.github.io/blob/main/tools/heat_pipe_limits.py"
  text="View the source on GitHub"
  icon="fa-brands fa-github"
  style="bare"
%}

The script is released under the MIT licence. The JavaScript calculator on this page is a direct port of it and agrees to within 0.2 %.

## References

1. S. W. Chi, *Heat Pipe Theory and Practice: A Sourcebook*, Hemisphere, 1976.
2. A. Faghri, *Heat Pipe Science and Technology*, 2nd ed., Global Digital Press, 2016.
3. C. A. Busse, "Theory of the ultimate heat transfer limit of cylindrical heat pipes", *International Journal of Heat and Mass Transfer* 16 (1973) 169–186.
4. D. Reay, P. Kew and R. McGlen, *Heat Pipes: Theory, Design and Applications*, 6th ed., Butterworth-Heinemann, 2014.
5. G. P. Peterson, *An Introduction to Heat Pipes: Modeling, Testing, and Applications*, Wiley, 1994.
6. P. Nemec, A. Čaja and M. Malcho, "Mathematical model for heat transfer limitations of heat pipe", *Mathematical and Computer Modelling* 57 (2013) 126–136.
7. W. W. Wits, R. Groot and D. Jafari, "To bend or not to bend: impact on heat pipe performance", *29th International Workshop on Thermal Investigations of ICs and Systems (THERMINIC)*, 2023, [doi:10.1109/THERMINIC60375.2023.10325908](https://doi.org/10.1109/THERMINIC60375.2023.10325908).
8. Boyd Corporation, [*Copper–water heat pipes* product guide](https://info.boydcorp.com/hubfs/Thermal/Two-Phase-Cooling/Boyd-Copper-Water-Heat-Pipes.pdf).
9. Wakefield-Vette, [*Heat pipe selection guide*](https://www.farnell.com/datasheets/2632392.pdf).
10. W. Wagner and A. Pruß, "The IAPWS formulation 1995 for the thermodynamic properties of ordinary water substance for general and scientific use", *Journal of Physical and Chemical Reference Data* 31 (2002) 387–535.
11. I. H. Bell, J. Wronski, S. Quoilin and V. Lemort, "Pure and pseudo-pure fluid thermophysical property evaluation and the open-source thermophysical property library CoolProp", *Industrial & Engineering Chemistry Research* 53 (2014) 2498–2508.

{%
  include button.html
  link="research"
  text="Our research on two-phase thermal management"
  icon="fa-solid fa-arrow-right"
  flip=true
  style="bare"
%}
