---
title: Team
nav:
  order: 3
  tooltip: About our team
---

# {% include icon.html icon="fa-solid fa-users" %}Team

Our group brings together postdoctoral researchers, research fellows and PhD students working on thermal management and clean energy.

{% include section.html %}

{% include list.html data="members" component="portrait" filter="role == 'principal-investigator'" %}

{% include section.html %}

## Postdoctoral researchers and fellows

{% include list.html data="members" component="portrait" filter="role == 'postdoc' or role == 'msca-fellow'" %}

{% include section.html %}

## PhD students

{% include list.html data="members" component="portrait" filter="role == 'phd' or role == 'visiting-phd'" %}

{% include section.html %}

## Master by Research students

{% include list.html data="members" component="portrait" filter="role == 'mres'" %}

{% include section.html %}

## Alumni

{% include list.html data="members" component="portrait" filter="role == 'alumni'" %}

{% include section.html %}

Interested in joining us? See [opportunities](../join/).
