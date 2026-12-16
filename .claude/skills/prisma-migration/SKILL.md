---
name: prisma-migration
description: kkiri API의 데이터베이스 스키마(apps/api/prisma/schema.prisma)를 바꿀 때 쓰는 절차. 마이그레이션 생성, 하위 호환(expand/contract) 판단, 직렬화·계약·테스트 갱신까지 다룬다.
---

# Prisma 스키마 변경

`.claude/rules/backend-data.md`를 따른다.

## 1. 변경 분류

| 변경                                       | 방식                                                                                            |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| 테이블·nullable 컬럼·기본값 있는 컬럼 추가 | 한 번에                                                                                         |
| 인덱스·unique 추가                         | 한 번에(기존 데이터가 제약을 위반하지 않는지 먼저 확인)                                         |
| NOT NULL 컬럼 추가                         | 기본값과 함께 추가, 또는 nullable 추가 → 백필 → NOT NULL 순서                                   |
| 컬럼·테이블 이름 변경, 삭제, 타입 변경     | expand → migrate → contract: 새 것 추가 → 코드가 새 것에 쓰기 → 백필 → 다음 배포에서 옛 것 제거 |

이름 변경을 Prisma가 drop + add로 만들면 데이터가 사라진다 — 생성된 SQL을 반드시 읽는다.

## 2. 실행

```bash
# 1) apps/api/prisma/schema.prisma 수정
pnpm --filter @kkiri/api db:migrate --name <snake_case_설명>   # SQL 생성 + 로컬 DB 적용 + 클라이언트 생성
# 2) apps/api/prisma/migrations/<timestamp>_<name>/migration.sql 검토
```

- 이미 커밋된 마이그레이션 파일은 수정하지 않는다. 고칠 게 있으면 새 마이그레이션.
- 인덱스·제약 이름은 Prisma 기본 규칙을 따른다.
- `prisma migrate reset`은 사용자가 요청할 때만(로컬 데이터 삭제).

## 3. 코드 갱신

- 해당 컨텍스트 `infrastructure/`의 row ↔ 엔티티 매핑(`to*`)과 엔티티 props, 필요하면 도메인 메서드·repository 포트.
- 응답 DTO 매퍼(application) 또는 `*Queries` 구현 — 응답에 노출할 필드만.
- 응답에 나가는 필드면 `packages/schema`도 갱신(→ `packages.md`의 계약 변경 순서, `contract-checker`).
- 테스트 정리 대상 테이블이 새로 생겼으면 `apps/api/test/app.ts`의 `TABLES` 목록에 추가(FK 순서 주의).
- 시간 컬럼은 `@db.Timestamptz`, 사용자 날짜는 `@db.Date`.
- 동시성이 걸린 값(카운터, 정원)은 unique 제약 또는 원자적 SQL로(→ `backend-data.md`).

## 4. 검증

```bash
pnpm --filter @kkiri/api typecheck
pnpm --filter @kkiri/api test          # global-setup이 테스트 DB에 migrate deploy를 돌린다
```

CI는 빈 DB에 처음부터 마이그레이션을 적용하므로, 로컬 DB에서만 통과하는 수동 변경이 없어야 한다.
