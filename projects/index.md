---
title: Projects
nav:
  order: 1.5
  tooltip: Funded research projects
---

# {% include icon.html icon="fa-solid fa-diagram-project" %}Projects

Funded research projects led by or involving the group, with partners across industry, government and academia.

{%
  include button.html
  link="https://research-information.bris.ac.uk/en/persons/bo-li/projects/"
  text="All projects on the Bristol Research Portal"
  icon="fa-solid fa-arrow-up-right-from-square"
  flip=true
  style="bare"
%}

{% include section.html %}

## Active

{% include list.html component="card" data="projects" filter="group == 'active'" style="small" %}

{% include section.html %}

## Starting soon

{% include list.html component="card" data="projects" filter="group == 'upcoming'" style="small" %}

{% include section.html %}

## Completed

{% include list.html component="card" data="projects" filter="group == 'finished'" style="small" %}
