# Eretan Blender coastal world

Original vegetation and utility models, materials and generation code: TERRA, MIT.
Trees, palms, poles and cables are illustrative environmental design, not a surveyed inventory.

The terrain and native scene contain derivatives of geographical sources:

- Coastline, road centre lines, building footprints: © OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright
- Terrain: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. https://registry.opendata.aws/copernicus-dem/

Terrain is a display-interpolated DSM with an illustrative coastal transition and shallow sea bed. Source dates, datum and analytical grid remain as documented in /data/eretan/sources.json. No satellite photograph is included. The code licence does not relicense OSM or Copernicus source data.

Editable scene: assets/blender/terra_eretan_world.blend in the source repository. Rebuild with npm run assets:world -- --render using Blender 5.3. The runtime kit uses shared meshes and instancing.
