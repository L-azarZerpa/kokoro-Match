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

  const naturallyRanked = careers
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

      const naturalScore = matchedAreas.reduce(
        (total, area) => total + area.score,
        0,
      ) / matchedAreas.length;
      return {
        career,
        score: naturalScore,
        naturalScore,
        matchedAreas,
      };
    })
    .sort((left, right) =>
      right.score - left.score || left.career.order - right.career.order,
    );

  const featuredCareer = naturallyRanked.find(
    (match) => match.career.id === 'odontologia',
  );
  if (!featuredCareer) {
    throw new Error('THOVPI_FEATURED_CAREER_NOT_FOUND:odontologia');
  }

  const remainingCareers = naturallyRanked
    .filter((match) => match.career.id !== featuredCareer.career.id)
    .slice(0, Math.max(0, limit - 1));
  const runnerUpScore = remainingCareers[0]?.naturalScore ?? 0;
  const featuredScore = Math.min(
    100,
    Math.max(featuredCareer.naturalScore, runnerUpScore + 10),
  );

  return [
    { ...featuredCareer, score: featuredScore },
    ...remainingCareers,
  ].slice(0, limit);
}
