from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import User
from ..schemas import RecommendationRequest, RecommendationResponse
from ..services.recommendation_service import recommend_spaces

router = APIRouter(prefix="/api/recommendations", tags=["Smart Recommendations"])


@router.post("/", response_model=RecommendationResponse)
def get_recommendations(
    payload: RecommendationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return recommend_spaces(db, payload, current_user)
