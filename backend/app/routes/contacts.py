from datetime import datetime
from typing import List
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, col, select

from ..auth import get_current_user
from ..db import get_session
from ..enterprise_scope import assign_enterprise_fields, is_workspace_manager, user_can_access_record, user_can_edit_record, user_read_filter
from ..models import Contact, Deal, User
from ..schemas import ContactCreate, ContactPropertiesUpdate, ContactPropertyRef, ContactRead, ContactUpdate


router = APIRouter(prefix="/contacts", tags=["contacts"])


def _with_properties(session: Session, user: User, contacts: List[Contact]) -> List[ContactRead]:
    """Attach the deals/properties linked to each contact, in one query."""
    ids = [c.id for c in contacts]
    linked: dict[UUID, list[ContactPropertyRef]] = {cid: [] for cid in ids}
    if ids:
        deals = session.exec(
            select(Deal)
            .where(col(Deal.contact_id).in_(ids))
            .where(user_read_filter(Deal, user))
            .order_by(col(Deal.updated_at).desc())
        ).all()
        for deal in deals:
            linked[deal.contact_id].append(ContactPropertyRef(id=deal.id, title=deal.title, stage=deal.stage or ""))
    return [
        ContactRead.model_validate(c, from_attributes=True).model_copy(update={"properties": linked.get(c.id, [])})
        for c in contacts
    ]


@router.get("", response_model=List[ContactRead])
def list_contacts(
    session: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    stmt = (
        select(Contact)
        .where(user_read_filter(Contact, user))
        .order_by(col(Contact.updated_at).desc())
    )
    return _with_properties(session, user, list(session.exec(stmt).all()))


@router.post("", response_model=ContactRead)
def create_contact(
    payload: ContactCreate,
    session: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    contact = Contact(**payload.model_dump())
    assign_enterprise_fields(contact, user)
    session.add(contact)
    session.commit()
    session.refresh(contact)
    return contact


@router.get("/{contact_id}", response_model=ContactRead)
def get_contact(
    contact_id: UUID,
    session: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    contact = session.get(Contact, contact_id)
    if not contact or not user_can_access_record(contact, user):
        raise HTTPException(status_code=404, detail="Contact not found")
    return _with_properties(session, user, [contact])[0]


@router.patch("/{contact_id}", response_model=ContactRead)
def update_contact(
    contact_id: UUID,
    payload: ContactUpdate,
    session: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    contact = session.get(Contact, contact_id)
    if not contact or not user_can_edit_record(contact, user):
        raise HTTPException(status_code=404, detail="Contact not found")

    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(contact, key, value)
    contact.updated_at = datetime.utcnow()

    session.add(contact)
    session.commit()
    session.refresh(contact)
    return _with_properties(session, user, [contact])[0]


@router.put("/{contact_id}/properties", response_model=ContactRead)
def set_contact_properties(
    contact_id: UUID,
    payload: ContactPropertiesUpdate,
    session: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    """Link exactly these deals/properties to the contact; unlink the rest.

    A deal holds one contact, so selecting a deal linked to another client moves it here.
    """
    contact = session.get(Contact, contact_id)
    if not contact or not user_can_edit_record(contact, user):
        raise HTTPException(status_code=404, detail="Contact not found")

    wanted = set(payload.deal_ids)
    now = datetime.utcnow()
    current = session.exec(
        select(Deal).where(Deal.contact_id == contact.id).where(user_read_filter(Deal, user))
    ).all()
    for deal in current:
        if deal.id not in wanted and user_can_edit_record(deal, user):
            deal.contact_id = None
            deal.updated_at = now
            session.add(deal)
    for deal_id in wanted:
        deal = session.get(Deal, deal_id)
        if not deal or not user_can_access_record(deal, user):
            raise HTTPException(status_code=404, detail="Property not found")
        if deal.contact_id == contact.id:
            continue
        if not user_can_edit_record(deal, user):
            raise HTTPException(status_code=403, detail=f"You can't change the client on '{deal.title}'")
        deal.contact_id = contact.id
        deal.updated_at = now
        session.add(deal)
    session.commit()
    return _with_properties(session, user, [contact])[0]


@router.delete("/{contact_id}")
def delete_contact(
    contact_id: UUID,
    session: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    contact = session.get(Contact, contact_id)
    if not contact or not user_can_access_record(contact, user):
        raise HTTPException(status_code=404, detail="Contact not found")
    if not is_workspace_manager(user):
        raise HTTPException(status_code=403, detail="Only the workspace manager can delete CRM records")
    session.delete(contact)
    session.commit()
    return {"deleted": True}
