---
---

# Thermal Management & Clean Energy Lab

We are a research group in the School of Electrical, Electronic and Mechanical Engineering at the University of Bristol, led by [Dr Bo Li](team/).
We develop cooling technologies and clean energy systems for a low-carbon, electrified future: two-phase cooling for power electronics and AI hardware, hydrogen fuel cells for zero-emission flight, and the data-driven tools and microfabrication methods that support them.

{%
  include button.html
  link="research"
  text="Our research"
  icon="fa-solid fa-arrow-right"
  flip=true
%}
{%
  include button.html
  link="join"
  text="Join us"
  icon="fa-solid fa-arrow-right"
  flip=true
%}

{% assign active_projects = site.data.projects | where: "group", "active" %}
<div class="lab-stats">
  <div class="lab-stat"><span class="lab-stat-value" data-count="{{ site.data.citations.size }}">{{ site.data.citations.size }}</span><span class="lab-stat-label">Publications</span></div>
  <div class="lab-stat"><span class="lab-stat-value" data-count="{{ site.data.projects.size }}">{{ site.data.projects.size }}</span><span class="lab-stat-label">Funded projects</span></div>
  <div class="lab-stat"><span class="lab-stat-value" data-count="{{ active_projects.size }}">{{ active_projects.size }}</span><span class="lab-stat-label">Active projects</span></div>
  <div class="lab-stat"><span class="lab-stat-value" data-count="{{ site.members.size }}">{{ site.members.size }}</span><span class="lab-stat-label">Team members</span></div>
</div>

<p class="lab-funders">FUNDERS &amp; PARTNERS · <b>ATI</b> · <b>EPSRC</b> · <b>Innovate UK</b> · <b>Royal Society</b> · <b>APC</b> · <b>ECPE</b> · <b>ZeroAvia</b> · <b>Dynex</b> · <b>GKN</b> · <b>AVL UK</b></p>

{% include section.html %}

## Highlights

{% capture text %}

Two-phase thermal management for power electronics, cooling for AI chips and data centres, hydrogen fuel cells for clean aviation, hydrogen storage and integrated energy systems, and AI-enabled thermal engineering.

{%
  include button.html
  link="research"
  text="Explore our research themes"
  icon="fa-solid fa-arrow-right"
  flip=true
  style="bare"
%}

{% endcapture %}

{%
  include feature.html
  image="images/feature-thermal.svg"
  link="research"
  title="Our Research"
  text=text
%}

{% capture text %}

Journal articles and conference papers from the group, updated automatically from ORCID.

{%
  include button.html
  link="publications"
  text="See our publications"
  icon="fa-solid fa-arrow-right"
  flip=true
  style="bare"
%}

{% endcapture %}

{%
  include feature.html
  image="images/feature-boiling.svg"
  link="publications"
  title="Our Publications"
  flip=true
  text=text
%}

{% capture text %}

Postdoctoral researchers, fellows and PhD students working across thermal engineering and clean energy.

{%
  include button.html
  link="team"
  text="Meet our team"
  icon="fa-solid fa-arrow-right"
  flip=true
  style="bare"
%}

{% endcapture %}

{%
  include feature.html
  image="images/feature-hydrogen.svg"
  link="team"
  title="Our Team"
  text=text
%}
