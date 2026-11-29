import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { PageContent } from '@/app/dashboard/users/PageContent'
import { PAGE_SIZE } from '@/constants/common'
import { ROUTES } from '@/constants/routes'
import {
  API_FALLBACK_ERRORS,
  DIALOG_MESSAGES,
  ERROR_MESSAGES,
  SUCCESS_MESSAGES,
} from '@/constants/messages'
import {
  useDeleteUser,
  useUpdateUserInfo,
  useUpdateUserRole,
  useUsers,
  type UseUsersParams,
} from '@/hooks/useUser'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { UserRole, UserStatus } from '@repo/constants'

let navQueryString = ''

const mockReplace = jest.fn((href: string) => {
  navQueryString = href.includes('?') ? href.split('?')[1] : ''
})

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
  useRouter: jest.fn(),
  useSearchParams: jest.fn(),
}))

jest.mock('@/hooks/useUser', () => ({
  useDeleteUser: jest.fn(),
  useUsers: jest.fn(),
  useUpdateUserRole: jest.fn(),
  useUpdateUserInfo: jest.fn(),
}))

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
  },
}))

jest.mock('@/components/Select', () => ({
  Select: ({
    selected,
    onValueChange,
    options,
    ariaLabel,
  }: {
    selected?: string
    onValueChange?: (value: string) => void
    options: { value: string; label: string }[]
    ariaLabel?: string
  }) => (
    <select
      aria-label={ariaLabel}
      value={selected ?? ''}
      onChange={(event) => onValueChange?.(event.target.value)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
}))

const mockUsePathname = jest.mocked(usePathname)
const mockUseRouter = jest.mocked(useRouter)
const mockUseSearchParams = jest.mocked(useSearchParams)
const mockUseUsers = jest.mocked(useUsers)
const mockUseUpdateUserRole = jest.mocked(useUpdateUserRole)
const mockUseUpdateUserInfo = jest.mocked(useUpdateUserInfo)
const mockUseDeleteUser = jest.mocked(useDeleteUser)
const mockToastSuccess = jest.mocked(toast.success)
const refetchMock = jest.fn()
const mutateUserRoleMock = jest.fn()
const mutateUserInfoMock = jest.fn()
const mutateDeleteUserMock = jest.fn()

/** Simulated API page size in tests (response meta `limit`). */
const MOCK_USERS_PAGE_SIZE = 4

function mockUsersByApiParams(params: UseUsersParams = {}) {
  const page = params.page ?? 1
  const search = params.search?.trim().toLowerCase() ?? ''
  const roleFilter = params.role

  const base = {
    isLoading: false,
    isFetching: false,
    isError: false,
    errorMessage: null,
    refetch: refetchMock,
  }

  let list = [...usersFixture]

  if (search.length > 0) {
    list = list.filter((u) => {
      const name = (u.name ?? `${u.firstName} ${u.lastName}`)
        .trim()
        .toLowerCase()
      const email = (u.email ?? '').toLowerCase()
      return name.includes(search) || email.includes(search)
    })
  }

  if (roleFilter) {
    list = list.filter((u) => u.role === roleFilter)
  }

  if (params.status) {
    list = list.filter((u) => u.status === params.status)
  }

  const pageSize = MOCK_USERS_PAGE_SIZE
  const totalCount = list.length
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize) || 1)
  const start = (page - 1) * pageSize
  const slice = list.slice(start, start + pageSize)

  return {
    ...base,
    users: slice,
    meta: {
      limit: pageSize,
      currentPage: page,
      pageCount,
      totalCount,
    },
  }
}

const usersFixture = [
  {
    id: 'u-1',
    email: 'julian.v@sensorybrew.com',
    firstName: 'Julian',
    lastName: 'Vance',
    name: 'Julian Vance',
    avatarUrl: 'https://i.pravatar.cc/100?img=12',
    role: UserRole.ADMIN,
    status: UserStatus.ACTIVE,
  },
  {
    id: 'u-2',
    email: 'e.rossi@sensorybrew.com',
    firstName: 'Elena',
    lastName: 'Rossi',
    name: 'Elena Rossi',
    avatarUrl: 'https://i.pravatar.cc/100?img=32',
    role: UserRole.USER,
    status: UserStatus.ACTIVE,
  },
  {
    id: 'u-3',
    email: 'm.thorne@sensorybrew.com',
    firstName: 'Marcus',
    lastName: 'Thorne',
    name: 'Marcus Thorne',
    avatarUrl: 'https://i.pravatar.cc/100?img=15',
    role: UserRole.USER,
    status: UserStatus.INACTIVE,
  },
  {
    id: 'u-4',
    email: 's.bloom@sensorybrew.com',
    firstName: 'Sasha',
    lastName: 'Bloom',
    name: 'Sasha Bloom',
    avatarUrl: 'https://i.pravatar.cc/100?img=47',
    role: UserRole.ADMIN,
    status: UserStatus.ACTIVE,
  },
  {
    id: 'u-5',
    email: 'l.carter@sensorybrew.com',
    firstName: 'Lena',
    lastName: 'Carter',
    name: 'Lena Carter',
    avatarUrl: 'https://i.pravatar.cc/100?img=6',
    role: UserRole.USER,
    status: UserStatus.ACTIVE,
  },
  {
    id: 'u-6',
    email: 'n.grimes@sensorybrew.com',
    firstName: 'Noah',
    lastName: 'Grimes',
    name: 'Noah Grimes',
    avatarUrl: 'https://i.pravatar.cc/100?img=9',
    role: UserRole.ADMIN,
    status: UserStatus.INACTIVE,
  },
]

const chooseRole = async (
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  label: 'User' | 'Admin',
) => {
  await user.click(
    screen.getByRole('button', { name: `Change role for ${name}` }),
  )
  const menu = await screen.findByRole('menu')
  await user.click(within(menu).getByRole('menuitem', { name: label }))
}

function renderUsersPage() {
  mockUseSearchParams.mockImplementation(
    () =>
      new URLSearchParams(navQueryString) as ReturnType<typeof useSearchParams>,
  )
  return render(<PageContent />)
}

describe('Dashboard users page', () => {
  beforeEach(() => {
    navQueryString = ''
    mockReplace.mockClear()
    mockUsePathname.mockReturnValue('/dashboard/users')
    mockUseRouter.mockReturnValue({
      replace: mockReplace,
    } as unknown as ReturnType<typeof useRouter>)
    mockUseSearchParams.mockImplementation(
      () =>
        new URLSearchParams(navQueryString) as ReturnType<
          typeof useSearchParams
        >,
    )
    refetchMock.mockReset()
    mockUseUsers.mockImplementation((params) => mockUsersByApiParams(params))
    mutateUserRoleMock.mockReset()
    mutateUserInfoMock.mockReset()
    mutateDeleteUserMock.mockReset()
    mockToastSuccess.mockReset()
    mockUseUpdateUserRole.mockReturnValue({
      mutate: mutateUserRoleMock,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateUserRole>)
    mockUseUpdateUserInfo.mockReturnValue({
      mutate: mutateUserInfoMock,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateUserInfo>)
    mockUseDeleteUser.mockReturnValue({
      mutate: mutateDeleteUserMock,
      isPending: false,
    } as unknown as ReturnType<typeof useDeleteUser>)
  })

  it('renders manage users heading with first page records', () => {
    renderUsersPage()

    expect(
      screen.getByRole('heading', { name: 'Manage Users' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Invite User/i })).toBeDisabled()

    expect(screen.getByText('julian.v@sensorybrew.com')).toBeInTheDocument()
    expect(screen.getByText('s.bloom@sensorybrew.com')).toBeInTheDocument()
    expect(
      screen.queryByText('l.carter@sensorybrew.com'),
    ).not.toBeInTheDocument()
  })

  it('renders the header with PageHeader', () => {
    renderUsersPage()

    const header = screen.getByRole('banner')
    expect(within(header).getByRole('navigation', { name: 'breadcrumb' })).toBe(
      header.firstElementChild,
    )
    const view = within(header)
    expect(view.getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'href',
      ROUTES.DASHBOARD,
    )
    const title = view.getByRole('heading', { level: 1, name: 'Manage Users' })
    expect(title).toHaveClass('text-4xl', 'font-semibold')
    expect(title).not.toHaveClass('text-5xl')
    expect(view.getByRole('paragraph')).toHaveTextContent(
      'Oversee your users and their roles.',
    )
    const action = view.getByRole('button', { name: /invite user/i })
    expect(action).toBeDisabled()
    expect(action.parentElement).toHaveClass(
      'flex-wrap',
      'gap-3',
      'w-full',
      'justify-end',
      'sm:w-auto',
    )
  })

  it('filters users by keyword via API params', async () => {
    const view = renderUsersPage()
    fireEvent.change(
      screen.getByRole('searchbox', { name: 'Filter users by name or email' }),
      { target: { value: 'marcus' } },
    )

    await waitFor(() => {
      expect(navQueryString).toContain('marcus')
    })
    view.rerender(<PageContent />)

    await waitFor(() => {
      expect(mockUseUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: 'marcus',
          page: 1,
          limit: PAGE_SIZE,
        }),
      )
    })
    expect(screen.getByText('m.thorne@sensorybrew.com')).toBeInTheDocument()
    expect(
      screen.queryByText('julian.v@sensorybrew.com'),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 1 users')
  })

  it('filters users by role via API params', async () => {
    const view = renderUsersPage()
    fireEvent.change(screen.getByLabelText('Role filter'), {
      target: { value: 'ADMIN' },
    })
    view.rerender(<PageContent />)

    await waitFor(() => {
      expect(mockUseUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: UserRole.ADMIN,
          page: 1,
          limit: PAGE_SIZE,
        }),
      )
    })
    expect(screen.getByText('julian.v@sensorybrew.com')).toBeInTheDocument()
    expect(screen.getByText('s.bloom@sensorybrew.com')).toBeInTheDocument()
    expect(
      screen.queryByText('m.thorne@sensorybrew.com'),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Showing 3 of 3 users')
  })

  it('renders a status filter with All statuses selected by default', () => {
    renderUsersPage()
    const select = screen.getByLabelText<HTMLSelectElement>('Status filter')
    expect(select).toHaveValue('all-status')
    expect(
      Array.from(select.options).map((option) => option.textContent),
    ).toEqual(['All statuses', 'Active', 'Inactive'])
    expect(mockUseUsers).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: undefined }),
    )
  })

  it('filters users by status via API params', async () => {
    navQueryString = 'page=2'
    const view = renderUsersPage()
    fireEvent.change(screen.getByLabelText('Status filter'), {
      target: { value: 'INACTIVE' },
    })
    view.rerender(<PageContent />)

    await waitFor(() => {
      expect(mockUseUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({
          status: UserStatus.INACTIVE,
          page: 1,
          limit: PAGE_SIZE,
        }),
      )
    })
    expect(screen.getByText('m.thorne@sensorybrew.com')).toBeInTheDocument()
    expect(screen.getByText('n.grimes@sensorybrew.com')).toBeInTheDocument()
    expect(
      screen.queryByText('julian.v@sensorybrew.com'),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Showing 2 of 2 users')

    fireEvent.change(screen.getByLabelText('Status filter'), {
      target: { value: 'all-status' },
    })
    view.rerender(<PageContent />)

    await waitFor(() => {
      expect(mockUseUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: undefined }),
      )
    })
    expect(navQueryString).not.toContain('status')
  })

  it('ignores an unknown status in the URL', () => {
    navQueryString = 'status=BOGUS'
    renderUsersPage()
    expect(mockUseUsers).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: undefined }),
    )
    expect(screen.getByLabelText('Status filter')).toHaveValue('all-status')
  })

  it('moves to next page', async () => {
    const user = userEvent.setup()
    const view = renderUsersPage()

    await user.click(screen.getByLabelText('Go to next page'))
    view.rerender(<PageContent />)

    expect(mockUseUsers).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2, limit: PAGE_SIZE }),
    )
    expect(screen.getByText('l.carter@sensorybrew.com')).toBeInTheDocument()
    expect(screen.getByText('n.grimes@sensorybrew.com')).toBeInTheDocument()
    expect(
      screen.queryByText('julian.v@sensorybrew.com'),
    ).not.toBeInTheDocument()
  })

  it('renders error state and retries', async () => {
    const user = userEvent.setup()
    mockUseUsers.mockImplementation(() => ({
      users: [],
      meta: null,
      isLoading: false,
      isFetching: false,
      isError: true,
      errorMessage: API_FALLBACK_ERRORS.USERS_LOAD,
      refetch: refetchMock,
    }))

    renderUsersPage()

    expect(screen.getByText(API_FALLBACK_ERRORS.USERS_LOAD)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(refetchMock).toHaveBeenCalledTimes(1)
  })

  it('opens delete dialog and confirms delete mutate', async () => {
    const user = userEvent.setup()
    renderUsersPage()

    await user.click(screen.getByRole('button', { name: /Delete Julian/i }))
    expect(screen.getByTestId('modal-confirm-delete-user')).toBeInTheDocument()
    expect(screen.getByText('Delete user?')).toBeInTheDocument()
    expect(screen.getByTestId('modal-confirm-delete-user')).toHaveTextContent(
      DIALOG_MESSAGES.USER.DELETE.DESCRIPTION('Julian Vance'),
    )

    await user.click(screen.getByRole('button', { name: /^delete$/i }))

    expect(mutateDeleteUserMock).toHaveBeenCalledWith(
      'u-1',
      expect.objectContaining({
        onSuccess: expect.any(Function),
        onError: expect.any(Function),
      }),
    )
  })

  it('closes delete dialog on cancel without calling mutate', async () => {
    const user = userEvent.setup()
    renderUsersPage()

    await user.click(screen.getByRole('button', { name: /Delete Julian/i }))
    await user.click(screen.getByRole('button', { name: /cancel/i }))

    expect(
      screen.queryByTestId('modal-confirm-delete-user'),
    ).not.toBeInTheDocument()
    expect(mutateDeleteUserMock).not.toHaveBeenCalled()
  })

  it('shows delete API error in dialog and toast on success', async () => {
    const user = userEvent.setup()
    renderUsersPage()

    await user.click(screen.getByRole('button', { name: /Delete Julian/i }))
    await user.click(screen.getByRole('button', { name: /^delete$/i }))

    const mutateArgs = mutateDeleteUserMock.mock.calls[0]?.[1] as
      { onError?: (error: unknown) => void; onSuccess?: () => void } | undefined
    mutateArgs?.onError?.(new Error('Cannot delete last admin'))
    await waitFor(() => {
      expect(screen.getByText('Cannot delete last admin')).toBeInTheDocument()
    })

    mutateArgs?.onError?.('boom')
    await waitFor(() => {
      expect(screen.getByText(ERROR_MESSAGES.NETWORK_ERROR)).toBeInTheDocument()
    })

    mutateArgs?.onSuccess?.()
    expect(mockToastSuccess).toHaveBeenCalledWith(SUCCESS_MESSAGES.USER_DELETED)
  })
  it('opens a role confirmation naming the user and the new role', async () => {
    const user = userEvent.setup()
    renderUsersPage()

    await chooseRole(user, 'Elena Rossi', 'Admin')

    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent(DIALOG_MESSAGES.USER.ROLE_CHANGE.TITLE)
    expect(dialog).toHaveTextContent(
      DIALOG_MESSAGES.USER.ROLE_CHANGE.DESCRIPTION[UserRole.ADMIN](
        'Elena Rossi',
      ),
    )
    expect(
      within(dialog).getByRole('button', {
        name: DIALOG_MESSAGES.USER.ROLE_CHANGE.ACTION,
      }),
    ).toBeInTheDocument()
    expect(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    ).toBeInTheDocument()
    expect(mutateUserRoleMock).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    await chooseRole(user, 'Julian Vance', 'User')
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      DIALOG_MESSAGES.USER.ROLE_CHANGE.DESCRIPTION[UserRole.USER](
        'Julian Vance',
      ),
    )
    expect(mutateUserRoleMock).not.toHaveBeenCalled()
  })

  it('cancelling the role confirmation keeps the role and calls no API', async () => {
    const user = userEvent.setup()
    renderUsersPage()

    await chooseRole(user, 'Elena Rossi', 'Admin')
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
    expect(mutateUserRoleMock).not.toHaveBeenCalled()
    expect(
      screen.getByRole('button', { name: 'Change role for Elena Rossi' }),
    ).toHaveTextContent(UserRole.USER)
  })

  it("disables the menu item of the user's current role", async () => {
    const user = userEvent.setup()
    renderUsersPage()

    await user.click(
      screen.getByRole('button', { name: 'Change role for Elena Rossi' }),
    )
    const menu = await screen.findByRole('menu')
    const currentRoleItem = within(menu).getByRole('menuitem', { name: 'User' })
    expect(currentRoleItem).toHaveAttribute('aria-disabled', 'true')

    await user.click(currentRoleItem)

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(mutateUserRoleMock).not.toHaveBeenCalled()
  })

  it('names the user by email when the name is empty', async () => {
    const user = userEvent.setup()
    mockUseUsers.mockReturnValue({
      ...mockUsersByApiParams(),
      users: [
        {
          id: 'u-9',
          email: 'no.name@sensorybrew.com',
          firstName: '',
          lastName: '',
          role: UserRole.USER,
          status: UserStatus.ACTIVE,
        },
      ],
    } as unknown as ReturnType<typeof useUsers>)
    renderUsersPage()

    await chooseRole(user, 'no.name@sensorybrew.com', 'Admin')

    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      DIALOG_MESSAGES.USER.ROLE_CHANGE.DESCRIPTION[UserRole.ADMIN](
        'no.name@sensorybrew.com',
      ),
    )
  })
  it('changes the role only after confirming', async () => {
    const user = userEvent.setup()
    renderUsersPage()

    await chooseRole(user, 'Elena Rossi', 'Admin')
    const dialog = await screen.findByRole('alertdialog')
    await user.click(
      within(dialog).getByRole('button', {
        name: DIALOG_MESSAGES.USER.ROLE_CHANGE.ACTION,
      }),
    )

    expect(mutateUserRoleMock).toHaveBeenCalledTimes(1)
    expect(mutateUserRoleMock).toHaveBeenCalledWith(
      { id: 'u-2', role: UserRole.ADMIN },
      expect.objectContaining({
        onSuccess: expect.any(Function),
        onError: expect.any(Function),
      }),
    )
    expect(
      screen.getByRole('button', {
        name: 'Change role for Elena Rossi',
        hidden: true,
      }),
    ).toHaveTextContent(UserRole.USER)
  })

  it('keeps the new role after success while the list still returns the old one', async () => {
    const user = userEvent.setup()
    const { rerender } = renderUsersPage()

    await chooseRole(user, 'Elena Rossi', 'Admin')
    const dialog = await screen.findByRole('alertdialog')
    await user.click(
      within(dialog).getByRole('button', {
        name: DIALOG_MESSAGES.USER.ROLE_CHANGE.ACTION,
      }),
    )
    const options = mutateUserRoleMock.mock.calls[0]?.[1] as
      { onSuccess?: () => void } | undefined
    act(() => {
      options?.onSuccess?.()
    })

    expect(mockToastSuccess).toHaveBeenCalledWith(
      SUCCESS_MESSAGES.USER_ROLE_UPDATED,
    )
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
    expect(
      screen.getByRole('button', { name: 'Change role for Elena Rossi' }),
    ).toHaveTextContent(UserRole.ADMIN)

    rerender(<PageContent />)

    expect(
      screen.getByRole('button', { name: 'Change role for Elena Rossi' }),
    ).toHaveTextContent(UserRole.ADMIN)
  })

  it('shows the role API error in the dialog and keeps the old role', async () => {
    const user = userEvent.setup()
    renderUsersPage()

    await chooseRole(user, 'Elena Rossi', 'Admin')
    const dialog = await screen.findByRole('alertdialog')
    await user.click(
      within(dialog).getByRole('button', {
        name: DIALOG_MESSAGES.USER.ROLE_CHANGE.ACTION,
      }),
    )
    const options = mutateUserRoleMock.mock.calls[0]?.[1] as
      { onError?: (error: unknown) => void } | undefined
    act(() => {
      options?.onError?.(new Error('Role update failed'))
    })

    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'Role update failed',
    )
    expect(
      screen.getByRole('button', {
        name: 'Change role for Elena Rossi',
        hidden: true,
      }),
    ).toHaveTextContent(UserRole.USER)

    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Cancel',
      }),
    )

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
    expect(
      screen.getByRole('button', { name: 'Change role for Elena Rossi' }),
    ).toHaveTextContent(UserRole.USER)
    expect(mutateUserRoleMock).toHaveBeenCalledTimes(1)
  })
})
