package models

import (
	"time"
)

type User struct {
	ID               int64     `json:"id" gorm:"primaryKey;autoIncrement"`
	ClerkID          string    `json:"clerk_id" gorm:"uniqueIndex;not null"`
	Email            string    `json:"email" gorm:"not null"`
	DisplayName      *string   `json:"display_name"`
	StripeCustomerID *string   `json:"stripe_customer_id" gorm:"uniqueIndex"`
	FavoriteGroupID  *int64    `json:"favorite_group_id" gorm:"column:favorite_group_id"`
	CreatedAt        time.Time `json:"created_at" gorm:"autoCreateTime"`
	UpdatedAt        time.Time `json:"updated_at" gorm:"autoUpdateTime"`
}

func (User) TableName() string {
	return "users"
}

type UserSettings struct {
	UserID                    int64      `json:"user_id" gorm:"primaryKey"`
	HideEnglish               bool       `json:"hide_english" gorm:"default:false"`
	SRSResetAt                *time.Time `json:"srs_reset_at"`
	UILanguage                string     `json:"ui_language" gorm:"default:'en'"`
	Timezone                  string     `json:"timezone" gorm:"default:'UTC'"`
	DailyReviewTarget         int        `json:"daily_review_target" gorm:"default:20"`
	CurrentJLPTLevel          int        `json:"current_jlpt_level" gorm:"default:5;check:current_jlpt_level >= 1 AND current_jlpt_level <= 5"`
	JLPTLevelAssessedAt       *time.Time `json:"jlpt_level_assessed_at"`
	JLPTLevelAssessmentMethod *string    `json:"jlpt_level_assessment_method"`
	CreatedAt                 time.Time  `json:"created_at" gorm:"autoCreateTime"`
	UpdatedAt                 time.Time  `json:"updated_at" gorm:"autoUpdateTime"`
}

func (UserSettings) TableName() string {
	return "user_settings"
}

type Role struct {
	ID       int    `json:"id" gorm:"primaryKey;autoIncrement"`
	RoleName string `json:"role_name" gorm:"uniqueIndex;not null"`
}

func (Role) TableName() string {
	return "roles"
}

type UserRole struct {
	UserID int64 `json:"user_id" gorm:"primaryKey"`
	RoleID int   `json:"role_id" gorm:"primaryKey"`

	RoleName string `json:"role_name" gorm:"-"`
}

func (UserRole) TableName() string {
	return "user_roles"
}

type Subscription struct {
	ID                   int64      `json:"id" gorm:"primaryKey;autoIncrement"`
	UserID               int64      `json:"user_id" gorm:"not null"`
	StripeSubscriptionID string     `json:"stripe_subscription_id" gorm:"uniqueIndex;not null"`
	Status               string     `json:"status" gorm:"not null"`
	CurrentPeriodEnd     *time.Time `json:"current_period_end"`
	CreatedAt            time.Time  `json:"created_at" gorm:"autoCreateTime"`
	UpdatedAt            time.Time  `json:"updated_at" gorm:"autoUpdateTime"`
}

func (Subscription) TableName() string {
	return "subscriptions"
}

type UserProfile struct {
	User         User          `json:"user"`
	Settings     UserSettings  `json:"settings"`
	Roles        []UserRole    `json:"roles"`
	Subscription *Subscription `json:"subscription,omitempty"`
}

type UpdateUserSettingsRequest struct {
	HideEnglish               *bool      `json:"hide_english"`
	SRSResetAt                *time.Time `json:"srs_reset_at"`
	UILanguage                *string    `json:"ui_language"`
	Timezone                  *string    `json:"timezone"`
	DailyReviewTarget         *int       `json:"daily_review_target" validate:"omitempty,min=1,max=100"`
	CurrentJLPTLevel          *int       `json:"current_jlpt_level" validate:"omitempty,min=1,max=5"`
	JLPTLevelAssessedAt       *time.Time `json:"jlpt_level_assessed_at"`
	JLPTLevelAssessmentMethod *string    `json:"jlpt_level_assessment_method"`
}
