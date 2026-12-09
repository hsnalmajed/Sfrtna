/**
 * A city page's sections (CityPlacesView): its tabs and the event any part of
 * the page sends to open one — «افتح الخطة الجاهزة» in the destination's
 * facts (CityInfoTabs) opens «خطتك السياحية» without a reload.
 */
export type CitySection = "places" | "activities" | "services" | "plan";

export const CITY_SECTION_EVENT = "sfr:city-section";

export function openCitySection(section: CitySection) {
  window.dispatchEvent(new CustomEvent<CitySection>(CITY_SECTION_EVENT, { detail: section }));
}
