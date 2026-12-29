"""What a page says about anything it sends that changes a balance."""
from fastapi import HTTPException
from pydantic import BaseModel, Field

from tools.shared.jwt_utils import CurrentUser


class Sent(BaseModel):
    # A one-time id, the same each time the page sends this one reward again.
    receipt: str | None = Field(default=None, max_length=64)
    # Whose it is. NOT who is asking, which is always the token: this can only refuse.
    student_id: str | None = Field(default=None, max_length=64)

    def refuse_if_not_from(self, current_user: CurrentUser) -> None:
        """A shared computer can send one student's work after the next has signed in: from the
        device's queue, or from a tab that was left open. A page from before this names nobody."""
        if self.student_id and self.student_id != current_user["sub"]:
            raise HTTPException(status_code=409, detail="Somebody else is signed in now, so this was not saved.")
