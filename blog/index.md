---
title: News
nav:
  order: 5
  tooltip: Group news and updates
---

# {% include icon.html icon="fa-solid fa-newspaper" %}News

Updates from the group: new papers, awards, grants, people and events.

{% include section.html %}

{% include search-box.html %}

{% include tags.html tags=site.tags %}

{% include search-info.html %}

{% include list.html data="posts" component="post-excerpt" %}
