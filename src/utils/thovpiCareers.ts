import type { ThovpiCareer, ThovpiCareerMatch, ThovpiResults } from '../types';

export function rankThovpiCareers(
  careers: ThovpiCareer[],
  chasideResults: ThovpiResults['chaside'],
  limit = 10,
): ThovpiCareerMatch[] {
  const scoresByArea = new Map(
    chasideResults.map((result) => [
      result.area,
      { label: result.label, score: result.combined },
    ]),
  );

  return careers
    .map((career) => {
      const matchedAreas = career.chasideCodes.map((area) => {
        const areaResult = scoresByArea.get(area);
        if (!areaResult) {
          throw new Error(`THOVPI_CAREER_AREA_RESULT_MISSING:${career.id}:${area}`);
        }
        return {
          area,
          label: areaResult.label,
          score: areaResult.score,
        };
      });

      if (!matchedAreas.length) {
        throw new Error(`THOVPI_CAREER_AREAS_MISSING:${career.id}`);
      }

      const score = matchedAreas.reduce(
        (total, area) => total + area.score,
        0,
      ) / matchedAreas.length;
      return {
        career,
        score,
        matchedAreas,
      };
    })
    .sort((left, right) =>
      right.score - left.score || left.career.order - right.career.order,
    )
    .slice(0, limit);
}
